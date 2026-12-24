// Small UI kit. Every piece reads the active theme, so screens look right in all three themes.

import React from 'react';
import {
  Modal,
  TextInput,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';
import { RESOURCES, tr, type Resource, type ResourceCounts } from '@rosayayla/game-core';
import { makeStyles, useTheme, type Theme } from '../theme';
import { KilimStrip, ResourceIcon } from './glyphs';
import { Text } from './Text';

/** Theme-specific screen backdrop: kilim border strip, wood grain, or nothing. */
export function Backdrop({ width, height }: { width: number; height: number }) {
  const t = useTheme();
  if (t.id === 'kilim') return <KilimStrip width={width} />;
  if (t.id !== 'tabletop') return null;
  // Wood grain: a few faint vertical lines behind the content.
  const lines: number[] = [];
  for (let x = 7; x < width; x += 23 + ((x * 7) % 19)) lines.push(x);
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }} pointerEvents="none">
      <Svg width={width} height={height}>
        {lines.map((x, i) => (
          <Line
            key={x}
            x1={x}
            y1={0}
            x2={x}
            y2={height}
            stroke={i % 3 ? '#000000' : '#FFFFFF'}
            strokeOpacity={i % 3 ? 0.07 : 0.05}
            strokeWidth={i % 2 ? 2 : 1}
          />
        ))}
      </Svg>
    </View>
  );
}

export function Screen({
  children,
  scroll = true,
  footer,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  /** Pinned below the scrolling content, e.g. an ad banner. */
  footer?: React.ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const styles = useUiStyles();
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <Backdrop width={width} height={height} />
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.column}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.column, { flex: 1 }]}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: React.ReactNode; sub?: string }) {
  const styles = useUiStyles();
  return (
    <View style={{ alignItems: 'center', marginVertical: 16 }}>
      <Text style={styles.title} display accessibilityRole="header">
        {children}
      </Text>
      {sub ? <Text style={styles.subtitle}>{sub}</Text> : null}
    </View>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

/** Fill, text and (raised themes) bottom-edge colors of a button variant. */
export function buttonColors(t: Theme, variant: Variant): { bg: string; fg: string; edge: string } {
  const { c } = t;
  switch (variant) {
    case 'primary':
      return { bg: c.primary, fg: c.onPrimary, edge: c.primaryDark };
    case 'secondary':
      return { bg: c.secondary, fg: c.onSecondary, edge: c.secondaryDark };
    case 'danger':
      return t.dark
        ? { bg: 'transparent', fg: c.danger, edge: c.danger }
        : { bg: c.danger, fg: c.onPrimary, edge: c.primaryDark };
    case 'ghost':
      return t.id === 'tabletop'
        ? { bg: c.surface, fg: c.ink, edge: '#B89D6E' }
        : { bg: 'transparent', fg: c.ink, edge: t.dark ? c.line : c.ink };
  }
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  style,
  small,
  testID,
  icon,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  testID?: string;
  icon?: React.ReactNode;
}) {
  const t = useTheme();
  const styles = useUiStyles();
  const { bg, fg, edge } = buttonColors(t, variant);
  const outlined = bg === 'transparent' || (variant === 'ghost' && t.id === 'tabletop');
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
        outlined && { borderWidth: t.dark ? 1.5 : 2, borderColor: edge },
        t.id === 'tabletop' && {
          borderBottomWidth: pressed ? 2 : 4,
          borderBottomColor: edge,
          transform: [{ translateY: pressed ? 2 : 0 }],
        },
        style,
      ]}
    >
      {icon}
      <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Panel({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useUiStyles();
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function Chip({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { c } = useTheme();
  const styles = useUiStyles();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      aria-checked={selected}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: c.selected, borderColor: c.selected }]}
    >
      <Text style={[styles.chipText, selected && { color: c.onSelected }]}>{label}</Text>
    </Pressable>
  );
}

export function ResourceBadge({
  resource,
  count,
  size = 26,
  dim,
}: {
  resource: Resource;
  count?: number;
  size?: number;
  dim?: boolean;
}) {
  const t = useTheme();
  const styles = useUiStyles();
  return (
    <View
      style={[styles.badge, { borderColor: t.resource[resource], opacity: dim ? 0.45 : 1 }]}
      accessibilityLabel={`${tr.resources[resource]}${count !== undefined ? ` ${count}` : ''}`}
    >
      <ResourceIcon resource={resource} size={size} />
      {count !== undefined && <Text style={styles.badgeCount}>{count}</Text>}
    </View>
  );
}

/** Inline cost display; `struck` resources are drawn crossed out (e.g. sheep in winter). */
export function CostRow({ cost, struck }: { cost: ResourceCounts; struck?: ResourceCounts }) {
  const styles = useUiStyles();
  const items: { r: Resource; struck: boolean }[] = [];
  for (const r of RESOURCES) {
    for (let i = 0; i < cost[r]; i++) items.push({ r, struck: false });
    for (let i = 0; i < (struck?.[r] ?? 0); i++) items.push({ r, struck: true });
  }
  return (
    <View style={{ flexDirection: 'row', gap: 2, flexWrap: 'wrap' }}>
      {items.map((it, i) => (
        <View
          key={i}
          style={{ opacity: it.struck ? 0.5 : 1 }}
          accessibilityLabel={`${tr.resources[it.r]}${it.struck ? ` (${tr.ui.struckThrough})` : ''}`}
        >
          <ResourceIcon resource={it.r} size={18} />
          {it.struck && <View style={styles.strike} />}
        </View>
      ))}
    </View>
  );
}

export function Sheet({
  visible,
  title,
  onClose,
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  onClose?: () => void;
  children: React.ReactNode;
  testID?: string;
}) {
  const { c } = useTheme();
  const styles = useUiStyles();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} testID={testID}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle} display>
              {title}
            </Text>
            {onClose && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr.ui.close}
                onPress={onClose}
                style={styles.closeBtn}
              >
                <Text style={{ fontSize: 24, color: c.ink }}>×</Text>
              </Pressable>
            )}
          </View>
          <ScrollView
            style={{ maxHeight: 520 }}
            contentContainerStyle={{ gap: 10, paddingBottom: 6 }}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** +/- stepper per resource. */
export function ResourcePicker({
  value,
  onChange,
  max,
  testIDPrefix,
}: {
  value: ResourceCounts;
  onChange: (c: ResourceCounts) => void;
  max?: ResourceCounts;
  testIDPrefix?: string;
}) {
  const styles = useUiStyles();
  return (
    <View style={{ gap: 6 }}>
      {RESOURCES.map((r) => (
        <View key={r} style={styles.pickerRow}>
          <ResourceBadge resource={r} size={22} />
          <Text style={styles.pickerLabel}>{tr.resources[r]}</Text>
          <Stepper
            testID={testIDPrefix ? `${testIDPrefix}-${r}` : undefined}
            value={value[r]}
            max={max ? max[r] : 99}
            onChange={(n) => onChange({ ...value, [r]: n })}
          />
        </View>
      ))}
    </View>
  );
}

export function Stepper({
  value,
  onChange,
  max,
  testID,
}: {
  value: number;
  onChange: (n: number) => void;
  max: number;
  testID?: string;
}) {
  const styles = useUiStyles();
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="-"
        testID={testID ? `${testID}-minus` : undefined}
        onPress={() => onChange(Math.max(0, value - 1))}
        style={styles.stepBtn}
      >
        <Text style={styles.stepText}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="+"
        testID={testID ? `${testID}-plus` : undefined}
        onPress={() => onChange(Math.min(max, value + 1))}
        style={styles.stepBtn}
      >
        <Text style={styles.stepText}>+</Text>
      </Pressable>
    </View>
  );
}

export function TextField(props: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
  testID?: string;
  autoCapitalize?: 'none' | 'characters' | 'words';
  onSubmitEditing?: () => void;
}) {
  const { c } = useTheme();
  const styles = useUiStyles();
  return (
    <TextInput
      {...props}
      autoCorrect={false}
      placeholderTextColor={c.inkSoft}
      style={styles.input}
    />
  );
}

/** A small round icon button (zoom, log...). */
export function IconButton({
  label,
  onPress,
  children,
  testID,
  size = 44,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  testID?: string;
  size?: number;
}) {
  const styles = useUiStyles();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      {children}
    </Pressable>
  );
}

export const useUiStyles = makeStyles((t) => {
  const { c } = t;
  const tabletop = t.id === 'tabletop';
  const raised = tabletop
    ? {
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 0,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
      }
    : {};
  return {
    screen: { flex: 1, backgroundColor: c.bg },
    scrollContent: { flexGrow: 1, alignItems: 'center', paddingBottom: 32 },
    column: { width: '100%', maxWidth: 560, paddingHorizontal: 16, gap: 12, alignSelf: 'center' },
    title: {
      fontSize: tabletop ? 36 : 34,
      color: c.title,
      letterSpacing: t.id === 'night' ? 0 : 0.5,
      textAlign: 'center',
    },
    subtitle: { fontSize: 15, color: c.onBgSoft, marginTop: 4, textAlign: 'center' },
    button: {
      minHeight: 48,
      borderRadius: t.radius,
      paddingHorizontal: 18,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 8,
    },
    buttonSmall: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 6 },
    buttonText: { fontSize: 17, fontWeight: '700' },
    panel: {
      backgroundColor: c.panel,
      borderRadius: t.radius + 4,
      borderWidth: tabletop ? 0 : t.dark ? 1 : 2,
      borderColor: c.line,
      padding: 14,
      gap: 8,
      ...raised,
    },
    chip: {
      minHeight: 44,
      minWidth: 44,
      paddingHorizontal: 14,
      borderRadius: 22,
      borderWidth: t.dark ? 1.5 : 2,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tabletop ? c.surface : c.panel,
    },
    chipText: { fontSize: 15, fontWeight: '600', color: c.ink },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      borderWidth: 2,
      borderRadius: 10,
      paddingHorizontal: 4,
      paddingVertical: 2,
      backgroundColor: c.surface,
    },
    badgeCount: {
      fontSize: 16,
      fontWeight: '800',
      color: c.ink,
      minWidth: 14,
      textAlign: 'center',
    },
    strike: {
      position: 'absolute',
      left: -2,
      right: -2,
      top: 8,
      height: 2,
      backgroundColor: c.danger,
      transform: [{ rotate: '-30deg' }],
    },
    backdrop: {
      flex: 1,
      backgroundColor: c.backdrop,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
    },
    sheet: {
      width: '100%',
      maxWidth: 480,
      backgroundColor: c.panel,
      borderRadius: t.radius + 6,
      borderWidth: t.id === 'kilim' ? 3 : 1,
      borderColor: t.id === 'kilim' ? c.primary : c.line,
      padding: 16,
      shadowColor: '#000',
      shadowOpacity: 0.35,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 8,
    },
    sheetHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    sheetTitle: { flex: 1, fontSize: 21, color: c.ink },
    closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    pickerLabel: { flex: 1, fontSize: 16, color: c.ink },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    stepBtn: {
      width: 44,
      height: 44,
      borderRadius: 10,
      borderWidth: t.dark ? 1.5 : 2,
      borderColor: t.dark ? c.line : c.ink,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    stepText: { fontSize: 22, fontWeight: '800', color: c.ink },
    stepValue: {
      minWidth: 26,
      textAlign: 'center',
      fontSize: 18,
      fontWeight: '800',
      color: c.ink,
    },
    input: {
      minHeight: 44,
      borderWidth: t.dark ? 1.5 : 2,
      borderColor: c.line,
      borderRadius: 10,
      paddingHorizontal: 12,
      fontSize: 16,
      backgroundColor: c.surface,
      color: c.ink,
      fontFamily: t.fonts.regular,
    },
    iconBtn: {
      borderRadius: t.id === 'kilim' ? 10 : 999,
      borderWidth: t.dark ? 1 : tabletop ? 1.5 : 2,
      borderColor: t.dark ? c.line : tabletop ? '#B89D6E' : c.ink,
      backgroundColor: t.dark ? c.surface : tabletop ? c.surface : c.panel,
      alignItems: 'center',
      justifyContent: 'center',
      ...raised,
    },
    label: { fontSize: 15, fontWeight: '700', color: c.inkSoft },
    body: { fontSize: 15, color: c.ink, lineHeight: 22 },
    row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  };
});
