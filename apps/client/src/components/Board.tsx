// Interactive hex board: SVG rendering + pan/zoom (PanResponder) + tap-to-target.

import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { getTopology, pips, type PlayerView } from '@rosayayla/game-core';
import { colors, playerColors, playerStroke, terrainColors } from '../theme/colors';
import {
  boardToContainer,
  boardViewBox,
  containerToBoard,
  harborAnchor,
  hexPolygon,
  nearestTarget,
  targetPosition,
  UNIT,
  type Target,
  type Transform,
} from '../game/geometry';
import {
  DairyShape,
  FountainShape,
  HouseShape,
  MansionShape,
  ResourceGlyph,
  TerrainMotif,
  WolfShape,
} from './glyphs';
import { tr } from '@rosayayla/game-core';

export interface BoardTargets {
  vertices: number[];
  edges: number[];
  hexes: number[];
}

interface Props {
  view: PlayerView;
  targets: BoardTargets;
  onTarget: (t: Target) => void;
  /** Hexes to emphasize (e.g. the ones that just produced). */
  flashHexes?: number[];
}

export function Board({ view, targets, onTarget, flashHexes = [] }: Props) {
  const topo = getTopology(view.config.board.rowLengths);
  const vb = useMemo(() => boardViewBox(topo), [topo]);
  const [size, setSize] = useState({ w: 1, h: 1 });
  const origin = useRef({ x: 0, y: 0 });
  const containerRef = useRef<React.ComponentRef<typeof View>>(null);
  const transform = useRef<Transform>({ scale: 1, tx: 0, ty: 0 });
  const anim = useRef({
    scale: new Animated.Value(1),
    tx: new Animated.Value(0),
    ty: new Animated.Value(0),
  }).current;

  const targetList = useMemo<Target[]>(
    () => [
      ...targets.vertices.map((id) => ({ kind: 'vertex' as const, id })),
      ...targets.edges.map((id) => ({ kind: 'edge' as const, id })),
      ...targets.hexes.map((id) => ({ kind: 'hex' as const, id })),
    ],
    [targets],
  );
  const targetsRef = useRef(targetList);
  targetsRef.current = targetList;
  const onTargetRef = useRef(onTarget);
  onTargetRef.current = onTarget;
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const apply = (t: Transform) => {
    const maxPan = Math.max(sizeRef.current.w, sizeRef.current.h) * t.scale * 0.6;
    t.tx = Math.max(-maxPan, Math.min(maxPan, t.tx));
    t.ty = Math.max(-maxPan, Math.min(maxPan, t.ty));
    transform.current = t;
    anim.scale.setValue(t.scale);
    anim.tx.setValue(t.tx);
    anim.ty.setValue(t.ty);
  };

  const gesture = useRef({
    startDist: 0,
    startScale: 1,
    startTx: 0,
    startTy: 0,
    moved: false,
    touches: 1,
  });

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          const g = gesture.current;
          g.moved = false;
          g.touches = e.nativeEvent.touches?.length ?? 1;
          g.startScale = transform.current.scale;
          g.startTx = transform.current.tx;
          g.startTy = transform.current.ty;
          g.startDist = 0;
        },
        onPanResponderMove: (e, s) => {
          const g = gesture.current;
          const touches = e.nativeEvent.touches ?? [];
          if (touches.length >= 2) {
            const d = Math.hypot(
              touches[0].pageX - touches[1].pageX,
              touches[0].pageY - touches[1].pageY,
            );
            if (g.startDist === 0) {
              g.startDist = d;
              g.startScale = transform.current.scale;
            }
            g.moved = true;
            apply({ ...transform.current, scale: clampScale((g.startScale * d) / g.startDist) });
            return;
          }
          if (Math.abs(s.dx) + Math.abs(s.dy) > 6) g.moved = true;
          if (g.moved && g.startDist === 0) {
            apply({ scale: transform.current.scale, tx: g.startTx + s.dx, ty: g.startTy + s.dy });
          }
        },
        onPanResponderRelease: (e: GestureResponderEvent) => {
          if (gesture.current.moved) return;
          const { pageX, pageY } = e.nativeEvent;
          const p = containerToBoard(
            pageX - origin.current.x,
            pageY - origin.current.y,
            sizeRef.current.w,
            sizeRef.current.h,
            vb,
            transform.current,
          );
          const scaleFactor = 1 / Math.max(0.6, transform.current.scale);
          const hit = nearestTarget(
            topo,
            targetsRef.current,
            p.x,
            p.y,
            UNIT * 0.55 * Math.max(1, scaleFactor),
          );
          if (hit) onTargetRef.current(hit);
        },
      }),
    [vb, topo],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
    containerRef.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
    });
  };
  const remeasure = () =>
    containerRef.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
    });

  // Test hook (web only): page coordinates of the current targets, used by Playwright.
  if (Platform.OS === 'web') {
    (globalThis as Record<string, unknown>).__rosaBoardTargets = () =>
      targetsRef.current.map((t) => {
        const p = targetPosition(topo, t);
        const c = boardToContainer(
          p.x,
          p.y,
          sizeRef.current.w,
          sizeRef.current.h,
          vb,
          transform.current,
        );
        return { ...t, x: c.x + origin.current.x, y: c.y + origin.current.y };
      });
  }

  const zoom = (f: number) =>
    apply({ ...transform.current, scale: clampScale(transform.current.scale * f) });

  const vertexSet = new Set(targets.vertices);
  const edgeSet = new Set(targets.edges);
  const hexSet = new Set(targets.hexes);
  const flash = new Set(flashHexes);
  const highlightR = 0.32 * UNIT;

  return (
    <View
      style={styles.wrap}
      ref={containerRef}
      onLayout={onLayout}
      onTouchStart={remeasure}
      {...responder.panHandlers}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ translateX: anim.tx }, { translateY: anim.ty }, { scale: anim.scale }] },
        ]}
        pointerEvents="none"
      >
        <Svg width={size.w} height={size.h} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}>
          {/* Sea with a kilim-like frame */}
          <Rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} rx={24} fill={colors.sea} />
          <Rect
            x={vb.x + 6}
            y={vb.y + 6}
            width={vb.w - 12}
            height={vb.h - 12}
            rx={20}
            fill="none"
            stroke={colors.seaDark}
            strokeWidth={3}
            strokeDasharray="10 6"
          />

          {/* Harbors */}
          {view.harbors.map((h, i) => {
            const a = harborAnchor(topo, h.edge);
            const ratio =
              h.type === 'generic'
                ? view.config.harborRatio.generic
                : view.config.harborRatio.special;
            return (
              <G key={`h${i}`}>
                <Line
                  x1={a.ax}
                  y1={a.ay}
                  x2={a.x}
                  y2={a.y}
                  stroke={colors.ink}
                  strokeWidth={3}
                  strokeDasharray="4 3"
                />
                <Line
                  x1={a.bx}
                  y1={a.by}
                  x2={a.x}
                  y2={a.y}
                  stroke={colors.ink}
                  strokeWidth={3}
                  strokeDasharray="4 3"
                />
                <Circle
                  cx={a.x}
                  cy={a.y}
                  r={15}
                  fill={colors.panel}
                  stroke={colors.ink}
                  strokeWidth={2}
                />
                {h.type === 'generic' ? (
                  <SvgText
                    x={a.x}
                    y={a.y + 5}
                    fontSize={13}
                    fontWeight="bold"
                    textAnchor="middle"
                    fill={colors.ink}
                  >
                    {`${ratio}:1`}
                  </SvgText>
                ) : (
                  <G>
                    <G transform={`translate(${a.x - 9} ${a.y - 13}) scale(0.75)`}>
                      <ResourceGlyph resource={h.type} />
                    </G>
                    <SvgText
                      x={a.x}
                      y={a.y + 13}
                      fontSize={9}
                      fontWeight="bold"
                      textAnchor="middle"
                      fill={colors.ink}
                    >
                      {`${ratio}:1`}
                    </SvgText>
                  </G>
                )}
              </G>
            );
          })}

          {/* Hexes */}
          {view.hexes.map((h, i) => {
            const c = topo.hexCenters[i];
            const cx = c.x * UNIT;
            const cy = c.y * UNIT;
            const blocked = view.seasonState?.blockedHexes.includes(i);
            return (
              <G key={`x${i}`}>
                <Polygon
                  points={hexPolygon(cx, cy, UNIT * 0.98)}
                  fill={terrainColors[h.terrain]}
                  stroke={colors.ink}
                  strokeWidth={2}
                />
                <Polygon
                  points={hexPolygon(cx, cy, UNIT * 0.82)}
                  fill="none"
                  stroke="rgba(255,253,248,0.35)"
                  strokeWidth={2}
                  strokeDasharray="3 4"
                />
                <G transform={`translate(${cx} ${cy}) scale(${UNIT})`}>
                  <TerrainMotif terrain={h.terrain} />
                </G>
                {h.number !== null && (
                  <G>
                    <Circle
                      cx={cx}
                      cy={cy + 10}
                      r={15}
                      fill={flash.has(i) ? colors.highlight : colors.panel}
                      stroke={colors.ink}
                      strokeWidth={1.5}
                    />
                    <SvgText
                      x={cx}
                      y={cy + 15}
                      fontSize={15}
                      fontWeight="bold"
                      textAnchor="middle"
                      fill={h.number === 6 || h.number === 8 ? colors.madder : colors.ink}
                    >
                      {String(h.number)}
                    </SvgText>
                    {Array.from({ length: pips(h.number) }, (_, k) => k).map((k, _i, arr) => (
                      <Circle
                        key={k}
                        cx={cx + (k - (arr.length - 1) / 2) * 3.4}
                        cy={cy + 20}
                        r={1.1}
                        fill={h.number === 6 || h.number === 8 ? colors.madder : colors.ink}
                      />
                    ))}
                  </G>
                )}
                {blocked && (
                  <G>
                    <Line
                      x1={cx - 20}
                      y1={cy - 20}
                      x2={cx + 20}
                      y2={cy + 20}
                      stroke={colors.indigo}
                      strokeWidth={4}
                    />
                    <Line
                      x1={cx + 20}
                      y1={cy - 20}
                      x2={cx - 20}
                      y2={cy + 20}
                      stroke={colors.indigo}
                      strokeWidth={4}
                    />
                  </G>
                )}
                {hexSet.has(i) && (
                  <Polygon
                    points={hexPolygon(cx, cy, UNIT * 0.9)}
                    fill="rgba(255,224,138,0.35)"
                    stroke={colors.highlight}
                    strokeWidth={4}
                  />
                )}
              </G>
            );
          })}

          {/* Fountains */}
          {view.fountains.map((f, i) => {
            const c = topo.hexCenters[f.hex];
            return (
              <G
                key={`f${i}`}
                transform={`translate(${c.x * UNIT + 22} ${c.y * UNIT - 14}) scale(13)`}
              >
                <FountainShape />
              </G>
            );
          })}

          {/* Wolves */}
          {view.wolves.map((h, i) => {
            const c = topo.hexCenters[h];
            return (
              <G
                key={`w${i}`}
                transform={`translate(${c.x * UNIT - (i ? 20 : 0)} ${c.y * UNIT - 18}) scale(15)`}
              >
                <WolfShape />
              </G>
            );
          })}

          {/* Paths */}
          {view.paths.map((owner, e) => {
            if (owner === null) return null;
            const [a, b] = topo.edges[e].vertices;
            const va = topo.vertices[a];
            const vbx = topo.vertices[b];
            const x1 = va.x * UNIT + (vbx.x - va.x) * UNIT * 0.15;
            const y1 = va.y * UNIT + (vbx.y - va.y) * UNIT * 0.15;
            const x2 = vbx.x * UNIT - (vbx.x - va.x) * UNIT * 0.15;
            const y2 = vbx.y * UNIT - (vbx.y - va.y) * UNIT * 0.15;
            return (
              <G key={`p${e}`}>
                <Line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={playerStroke[owner]}
                  strokeWidth={10}
                  strokeLinecap="round"
                />
                <Line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={playerColors[owner]}
                  strokeWidth={6}
                  strokeLinecap="round"
                />
              </G>
            );
          })}

          {/* Edge targets */}
          {targets.edges.map((e) => {
            const [a, b] = topo.edges[e].vertices;
            return (
              <Line
                key={`te${e}`}
                x1={topo.vertices[a].x * UNIT}
                y1={topo.vertices[a].y * UNIT}
                x2={topo.vertices[b].x * UNIT}
                y2={topo.vertices[b].y * UNIT}
                stroke={colors.highlight}
                strokeWidth={8}
                strokeOpacity={0.85}
                strokeLinecap="round"
                strokeDasharray="6 6"
              />
            );
          })}

          {/* Buildings */}
          {view.buildings.map((b, v) => {
            if (!b) return null;
            const p = topo.vertices[v];
            const props = { fill: playerColors[b.owner], stroke: playerStroke[b.owner] };
            return (
              <G
                key={`b${v}`}
                transform={`translate(${p.x * UNIT} ${p.y * UNIT}) scale(${b.type === 'house' ? 14 : 15})`}
              >
                {b.type === 'house' ? (
                  <HouseShape {...props} />
                ) : b.type === 'mansion' ? (
                  <MansionShape {...props} />
                ) : (
                  <DairyShape {...props} />
                )}
              </G>
            );
          })}

          {/* Vertex targets */}
          {targets.vertices.map((v) => {
            const p = topo.vertices[v];
            return (
              <Circle
                key={`tv${v}`}
                cx={p.x * UNIT}
                cy={p.y * UNIT}
                r={view.buildings[v] ? highlightR * 1.25 : highlightR * 0.5}
                fill={view.buildings[v] ? 'none' : 'rgba(255,224,138,0.8)'}
                stroke={colors.madder}
                strokeWidth={3}
              />
            );
          })}
        </Svg>
      </Animated.View>
      {edgeSet.size + vertexSet.size + hexSet.size > 0 && (
        <View style={styles.hint} pointerEvents="none">
          <Text style={styles.hintText}>{tr.ui.choosePlacement}</Text>
        </View>
      )}
      <View style={styles.zoom}>
        <ZoomButton label="+" a11y={tr.ui.zoomIn} onPress={() => zoom(1.25)} />
        <ZoomButton label="−" a11y={tr.ui.zoomOut} onPress={() => zoom(0.8)} />
        <ZoomButton
          label="◎"
          a11y={tr.ui.resetView}
          onPress={() => apply({ scale: 1, tx: 0, ty: 0 })}
        />
      </View>
    </View>
  );
}

function clampScale(s: number): number {
  return Math.max(0.7, Math.min(3, s));
}

function ZoomButton({
  label,
  a11y,
  onPress,
}: {
  label: string;
  a11y: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={a11y}
      accessibilityRole="button"
      onPress={onPress}
      style={styles.zoomBtn}
    >
      <Text style={styles.zoomText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, overflow: 'hidden', backgroundColor: colors.bgDark },
  zoom: { position: 'absolute', right: 8, bottom: 8, gap: 6 },
  zoomBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.panel,
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomText: { fontSize: 20, fontWeight: 'bold', color: colors.ink },
  hint: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(59,36,24,0.75)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  hintText: { color: colors.white, fontWeight: '600' },
});
