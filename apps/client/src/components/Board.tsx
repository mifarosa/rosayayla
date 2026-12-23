// Interactive hex board: SVG rendering + pan/zoom (PanResponder) + tap-to-target.

import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, G, Line, Polygon } from 'react-native-svg';
import { getTopology, type PlayerView } from '@rosayayla/game-core';
import { makeStyles, useTheme } from '../theme';
import { K, SKINS } from './board/skins';
import { Text } from './Text';
import { IconButton } from './ui';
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
import { DairyShape, FountainShape, HouseShape, MansionShape } from './glyphs';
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
  const t = useTheme();
  const skin = SKINS[t.id];
  const styles = useStyles();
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

  const staticLayer = useMemo(
    () => (
      <G>
        {skin.background(t, vb)}
        {skin.under.map((layer, li) =>
          view.hexes.map((h, i) => {
            const c = topo.hexCenters[i];
            return (
              <G
                key={`u${li}-${i}`}
                transform={`translate(${c.x * UNIT} ${c.y * UNIT}) scale(${K})`}
              >
                {layer(t, h.terrain)}
              </G>
            );
          }),
        )}
        {view.harbors.map((h, i) => (
          <G key={`h${i}`}>
            {skin.harbor(
              t,
              harborAnchor(topo, h.edge),
              h.type,
              h.type === 'generic'
                ? view.config.harborRatio.generic
                : view.config.harborRatio.special,
            )}
          </G>
        ))}
        {view.hexes.map((h, i) => {
          const c = topo.hexCenters[i];
          return (
            <G key={`x${i}`} transform={`translate(${c.x * UNIT} ${c.y * UNIT}) scale(${K})`}>
              {skin.tile(t, h.terrain)}
            </G>
          );
        })}
      </G>
    ),
    // The map itself never changes during a game; redraw it only on a new map or theme.
    [t, skin, vb, topo, view.hexes, view.harbors, view.config],
  );

  const blockedHexes = view.seasonState?.blockedHexes ?? [];
  const [pathOuter, pathInner] = skin.pathWidth;

  return (
    <View
      style={[styles.wrap, { backgroundColor: skin.containerBg(t) }]}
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
          {staticLayer}

          {/* Number tokens, blocked hexes and hex targets */}
          {view.hexes.map((h, i) => {
            const c = topo.hexCenters[i];
            const cx = c.x * UNIT;
            const cy = c.y * UNIT;
            return (
              <G key={`n${i}`}>
                {h.number !== null && (
                  <G transform={`translate(${cx} ${cy}) scale(${K})`}>
                    {skin.token(t, h.number, flash.has(i))}
                  </G>
                )}
                {blockedHexes.includes(i) && (
                  <G>
                    <Line
                      x1={cx - 20}
                      y1={cy - 20}
                      x2={cx + 20}
                      y2={cy + 20}
                      stroke={t.c.ink}
                      strokeOpacity={0.8}
                      strokeWidth={5}
                      strokeLinecap="round"
                    />
                    <Line
                      x1={cx + 20}
                      y1={cy - 20}
                      x2={cx - 20}
                      y2={cy + 20}
                      stroke={t.c.ink}
                      strokeOpacity={0.8}
                      strokeWidth={5}
                      strokeLinecap="round"
                    />
                  </G>
                )}
                {hexSet.has(i) && (
                  <Polygon
                    points={hexPolygon(cx, cy, UNIT * 0.9)}
                    fill="rgba(255,224,138,0.35)"
                    stroke={t.c.highlight}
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
            const y = skin.wolfY(view.hexes[h].number !== null);
            return (
              <G
                key={`w${i}`}
                transform={`translate(${c.x * UNIT} ${c.y * UNIT}) scale(${K}) translate(${i ? -15 : 0} ${y})`}
              >
                {skin.wolf(t)}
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
                {skin.pieceShadow && (
                  <Line
                    x1={x1}
                    y1={y1 + 4}
                    x2={x2}
                    y2={y2 + 4}
                    stroke="#000000"
                    strokeOpacity={0.3}
                    strokeWidth={pathOuter}
                    strokeLinecap="round"
                  />
                )}
                <Line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={t.playerStroke[owner]}
                  strokeWidth={pathOuter}
                  strokeLinecap="round"
                />
                <Line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={t.players[owner]}
                  strokeWidth={pathInner}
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
                stroke={t.c.highlight}
                strokeWidth={8}
                strokeOpacity={0.9}
                strokeLinecap="round"
                strokeDasharray="6 6"
              />
            );
          })}

          {/* Buildings */}
          {view.buildings.map((b, v) => {
            if (!b) return null;
            const p = topo.vertices[v];
            const scale = skin.pieceScale * (b.type === 'house' ? 1 : 1.07);
            const props = { fill: t.players[b.owner], stroke: t.playerStroke[b.owner] };
            const Shape =
              b.type === 'house' ? HouseShape : b.type === 'mansion' ? MansionShape : DairyShape;
            return (
              <G key={`b${v}`}>
                {skin.pieceShadow && (
                  <G transform={`translate(${p.x * UNIT + 2} ${p.y * UNIT + 4}) scale(${scale})`}>
                    <Shape fill="rgba(0,0,0,0.35)" stroke="none" />
                  </G>
                )}
                <G transform={`translate(${p.x * UNIT} ${p.y * UNIT}) scale(${scale})`}>
                  <Shape {...props} />
                </G>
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
                fill={view.buildings[v] ? 'none' : 'rgba(255,224,138,0.85)'}
                stroke={t.id === 'night' ? '#FFFFFF' : t.c.primary}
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
        <IconButton label={tr.ui.zoomIn} onPress={() => zoom(1.25)}>
          <Text style={styles.zoomText}>+</Text>
        </IconButton>
        <IconButton label={tr.ui.zoomOut} onPress={() => zoom(0.8)}>
          <Text style={styles.zoomText}>−</Text>
        </IconButton>
        <IconButton label={tr.ui.resetView} onPress={() => apply({ scale: 1, tx: 0, ty: 0 })}>
          <Text style={styles.zoomText}>◎</Text>
        </IconButton>
      </View>
    </View>
  );
}

function clampScale(s: number): number {
  return Math.max(0.7, Math.min(3, s));
}

const useStyles = makeStyles((t) => ({
  wrap: { flex: 1, overflow: 'hidden' },
  zoom: { position: 'absolute', right: 8, bottom: 8, gap: 6 },
  zoomText: { fontSize: 20, fontWeight: '700', color: t.c.ink },
  hint: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    backgroundColor: t.dark ? 'rgba(242,181,68,0.92)' : 'rgba(30,20,14,0.78)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  hintText: { color: t.dark ? '#2A1D05' : '#FFFDF8', fontWeight: '600' },
}));
