// Small UI kit in the kilim visual language.

import React from 'react';
import {
  Modal,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RESOURCES, tr, type Resource, type ResourceCounts } from '@rosayayla/game-core';
import { colors, resourceColors } from '../theme/colors';
import { KilimStrip, ResourceIcon } from './glyphs';

export function Screen({
  children,
  scroll = true,
}: {
  children: React.ReactNode;
  scroll?: boolean;
}) {
  const { width } = useWindowDimensions();
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <KilimStrip width={width} />
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.column}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.column, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <View style={{ alignItems: 'center', marginVertical: 16 }}>
      <Text style={styles.title} accessibilityRole="header">
        {children}
      </Text>
      {sub ? <Text style={styles.subtitle}>{sub}</Text> : null}
    </View>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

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
  const bg = {
    primary: colors.madder,
    secondary: colors.indigo,
    ghost: 'transparent',
    danger: colors.danger,
  }[variant];
  const fg = variant === 'ghost' ? colors.ink : colors.white;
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
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
        variant === 'ghost' && { borderWidth: 2, borderColor: colors.ink },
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
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected && { backgroundColor: colors.indigo, borderColor: colors.indigo },
      ]}
    >
      <Text style={[styles.chipText, selected && { color: colors.white }]}>{label}</Text>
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
  return (
    <View
      style={[styles.badge, { borderColor: resourceColors[resource], opacity: dim ? 0.45 : 1 }]}
      accessibilityLabel={`${tr.resources[resource]}${count !== undefined ? ` ${count}` : ''}`}
    >
      <ResourceIcon resource={resource} size={size} />
      {count !== undefined && <Text style={styles.badgeCount}>{count}</Text>}
    </View>
  );
}

/** Inline cost display; `struck` resources are drawn crossed out (e.g. sheep in winter). */
export function CostRow({ cost, struck }: { cost: ResourceCounts; struck?: ResourceCounts }) {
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
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} testID={testID}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            {onClose && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr.ui.close}
                onPress={onClose}
                style={styles.closeBtn}
              >
                <Text style={{ fontSize: 22, color: colors.ink }}>×</Text>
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
  return (
    <TextInput
      {...props}
      autoCorrect={false}
      placeholderTextColor={colors.inkSoft}
      style={{
        minHeight: 44,
        borderWidth: 2,
        borderColor: colors.line,
        borderRadius: 10,
        paddingHorizontal: 12,
        fontSize: 16,
        backgroundColor: colors.white,
        color: colors.ink,
      }}
    />
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { flexGrow: 1, alignItems: 'center', paddingBottom: 32 },
  column: { width: '100%', maxWidth: 560, paddingHorizontal: 16, gap: 12, alignSelf: 'center' },
  title: { fontSize: 34, fontWeight: '800', color: colors.madder, letterSpacing: 1 },
  subtitle: { fontSize: 15, color: colors.inkSoft, marginTop: 4, textAlign: 'center' },
  button: {
    minHeight: 48,
    borderRadius: 12,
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
    backgroundColor: colors.panel,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.line,
    padding: 14,
    gap: 8,
  },
  chip: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.panel,
  },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderWidth: 2,
    borderRadius: 10,
    paddingHorizontal: 4,
    paddingVertical: 2,
    backgroundColor: colors.white,
  },
  badgeCount: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
    minWidth: 14,
    textAlign: 'center',
  },
  strike: {
    position: 'absolute',
    left: -2,
    right: -2,
    top: 8,
    height: 2,
    backgroundColor: colors.danger,
    transform: [{ rotate: '-30deg' }],
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(30,20,14,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.panel,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: colors.madder,
    padding: 16,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: '800', color: colors.ink },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pickerLabel: { flex: 1, fontSize: 16, color: colors.ink },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  stepText: { fontSize: 22, fontWeight: '800', color: colors.ink },
  stepValue: {
    minWidth: 26,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
  },
  label: { fontSize: 15, fontWeight: '700', color: colors.inkSoft },
  body: { fontSize: 15, color: colors.ink, lineHeight: 22 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
});
