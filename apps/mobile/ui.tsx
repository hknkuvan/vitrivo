// Vitrivo bileşen kütüphanesi. Tüm ekranlar bunlardan kurulur.
// Ham stil değeri yazma — her şey theme.ts'ten gelir.
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentProps, type PropsWithChildren, type ReactNode } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, type LayoutChangeEvent, LayoutAnimation, PanResponder, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clampSliderHandle } from './authFlow';
import { fonts, layout, palette, radius, shadow, space, type as typeScale } from './theme';

type FeatherName = ComponentProps<typeof Feather>['name'];

// ---- Text --------------------------------------------------------------
type TextVariant = keyof typeof typeScale;
export function T({ variant = 'body', color, center, style, children }: PropsWithChildren<{
  variant?: TextVariant; color?: string; center?: boolean; style?: StyleProp<TextStyle>;
}>) {
  return (
    <Text style={[typeScale[variant], { color: color ?? palette.ink }, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

// ---- Screen scaffold --------------------------------------------------
export function Screen({ children, scroll = true, footer, pad = true, bg = palette.bg }: PropsWithChildren<{
  scroll?: boolean; footer?: ReactNode; pad?: boolean; bg?: string;
}>) {
  const insets = useSafeAreaInsets();
  const body = (
    <View style={[{ flex: 1 }, pad && { paddingHorizontal: layout.screenPadding }]}>{children}</View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingTop: insets.top }}>
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingBottom: space.xxl }}>
          {body}
        </ScrollView>
      ) : body}
      {footer != null && (
        <View style={{ paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: Math.max(insets.bottom, space.md) }}>
          {footer}
        </View>
      )}
    </View>
  );
}

// ---- Header ----------------------------------------------------------
export function ScreenHeader({ title, subtitle, onBack, onClose, right }: {
  title?: string; subtitle?: string; onBack?: () => void; onClose?: () => void; right?: ReactNode;
}) {
  return (
    <View style={{ paddingTop: space.sm, paddingBottom: space.lg }}>
      {(onBack || onClose || right) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.lg, minHeight: 40 }}>
          {onBack ? <IconButton icon="chevron-left" onPress={onBack} accessibilityLabel="Geri" /> : onClose ? <IconButton icon="x" onPress={onClose} accessibilityLabel="Kapat" /> : <View style={{ width: 40 }} />}
          {right ?? <View style={{ width: 40 }} />}
        </View>
      )}
      {title ? <T variant="display">{title}</T> : null}
      {subtitle ? <T variant="body" color={palette.inkMuted} style={{ marginTop: space.sm }}>{subtitle}</T> : null}
    </View>
  );
}

// ---- Progress bar ---------------------------------------------------
export function ProgressBar({ value }: { value: number }) {
  return (
    <View style={{ height: 4, borderRadius: radius.pill, backgroundColor: palette.fill, overflow: 'hidden', marginVertical: space.lg }}>
      <View style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, height: '100%', borderRadius: radius.pill, backgroundColor: palette.accent }} />
    </View>
  );
}

// ---- Button --------------------------------------------------------
type ButtonVariant = 'primary' | 'secondary' | 'plain' | 'black' | 'danger';
const BUTTON_BG: Record<ButtonVariant, string> = {
  primary: palette.accent, secondary: palette.accentSoft, plain: palette.fill, black: palette.black, danger: palette.danger,
};
const BUTTON_FG: Record<ButtonVariant, string> = {
  primary: palette.onAccent, secondary: palette.accentInk, plain: palette.ink, black: palette.onBlack, danger: '#FFFFFF',
};
export function Button({ title, onPress, variant = 'primary', icon, disabled, loading, style }: {
  title: string; onPress: () => void; variant?: ButtonVariant; icon?: FeatherName;
  disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const fg = BUTTON_FG[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [{
        minHeight: layout.buttonHeight, borderRadius: radius.pill, backgroundColor: BUTTON_BG[variant],
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
        paddingHorizontal: space.lg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
      }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Feather name={icon} size={18} color={fg} /> : null}
          <Text style={[typeScale.callout, { color: fg, fontFamily: fonts.sansSemibold }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

// ---- Icon button (circular) ---------------------------------------
export function IconButton({ icon, onPress, size = 40, tint = palette.ink, bg = palette.fill, accessibilityLabel }: {
  icon: FeatherName; onPress: () => void; size?: number; tint?: string; bg?: string; accessibilityLabel?: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => ({
      width: size, height: size, borderRadius: radius.pill, backgroundColor: bg,
      alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1,
    })}>
      <Feather name={icon} size={Math.round(size * 0.5)} color={tint} />
    </Pressable>
  );
}

// ---- Option (onboarding) ----------------------------------------
export function Option({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({
      minHeight: layout.optionHeight, borderRadius: radius.lg, paddingHorizontal: space.lg,
      backgroundColor: selected ? palette.accentSoft : palette.fill,
      borderWidth: selected ? 1.5 : 0, borderColor: palette.accent,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      opacity: pressed ? 0.85 : 1,
    })}>
      <Text style={[typeScale.callout, { color: palette.ink, flex: 1 }]}>{label}</Text>
      {selected ? <Feather name="check" size={18} color={palette.accent} /> : null}
    </Pressable>
  );
}

// ---- Field --------------------------------------------------------
export function Field({ label, error, right, style, ...props }: {
  label?: string; error?: string; right?: ReactNode; style?: StyleProp<ViewStyle>;
} & ComponentProps<typeof TextInput>) {
  return (
    <View style={[{ marginBottom: space.md }, style]}>
      {label ? <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.xs }}>{label.toUpperCase()}</T> : null}
      <View style={{
        minHeight: layout.fieldHeight, borderRadius: radius.pill, backgroundColor: palette.fill,
        flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md,
        borderWidth: error ? 1 : 0, borderColor: palette.danger,
      }}>
        <TextInput
          placeholderTextColor={palette.inkFaint}
          style={[{ flex: 1, color: palette.ink }, typeScale.body]}
          {...props}
        />
        {right}
      </View>
      {error ? <T variant="footnote" color={palette.danger} style={{ marginTop: space.xs }}>{error}</T> : null}
    </View>
  );
}

// ---- Card --------------------------------------------------------
export function Card({ children, style, onPress }: PropsWithChildren<{ style?: StyleProp<ViewStyle>; onPress?: () => void }>) {
  const inner = (
    <View style={[{ borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: 'rgba(228,226,220,0.8)', padding: space.lg, ...shadow.card }, style]}>
      {children}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}>{inner}</Pressable> : inner;
}

// ---- Grouped list (iOS settings) -------------------------------
export function SectionGroup({ header, children, collapsible = false, defaultCollapsed = true, count }: PropsWithChildren<{
  header?: string; collapsible?: boolean; defaultCollapsed?: boolean; count?: number;
}>) {
  const [collapsed, setCollapsed] = useState(collapsible ? defaultCollapsed : false);
  const open = !collapsible || !collapsed;
  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(180, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
    setCollapsed((value) => !value);
  };
  if (!header) {
    return (
      <View style={{ marginBottom: space.xl }}>
        <View style={{ borderRadius: radius.md, backgroundColor: palette.fill, overflow: 'hidden' }}>{children}</View>
      </View>
    );
  }
  return (
    <View style={{ marginBottom: space.xl }}>
      {collapsible ? (
        <Pressable onPress={toggle} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 32, marginBottom: space.sm, marginLeft: space.xs, paddingRight: space.xs }}>
          <T variant="caption" color={palette.inkMuted}>{header.toUpperCase()}</T>
          {typeof count === 'number' && count > 0 ? (
            <View style={{ marginLeft: space.xs, backgroundColor: palette.accentSoft, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 1 }}>
              <T variant="caption" color={palette.accent}>{count}</T>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={palette.inkFaint} />
        </Pressable>
      ) : (
        <T variant="caption" color={palette.inkMuted} style={{ marginBottom: space.sm, marginLeft: space.xs }}>{header.toUpperCase()}</T>
      )}
      {open ? <View style={{ borderRadius: radius.md, backgroundColor: palette.fill, overflow: 'hidden' }}>{children}</View> : null}
    </View>
  );
}
export function ListRow({ label, value, icon, onPress, danger, last }: {
  label: string; value?: string; icon?: FeatherName; onPress?: () => void; danger?: boolean; last?: boolean;
}) {
  const color = danger ? palette.danger : palette.ink;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => ({
      minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md,
      paddingHorizontal: space.lg, paddingVertical: space.md,
      borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: palette.hairline,
      backgroundColor: pressed && onPress ? palette.fillActive : 'transparent',
    })}>
      {icon ? <Feather name={icon} size={18} color={color} /> : null}
      <Text style={[typeScale.body, { color, flex: 1 }]}>{label}</Text>
      {value ? <Text style={[typeScale.body, { color: palette.inkMuted }]}>{value}</Text> : null}
      {onPress ? <Feather name="chevron-right" size={18} color={palette.inkFaint} /> : null}
    </Pressable>
  );
}

// ---- Tool tile (result editor grid) --------------------------
export function ToolTile({ icon, label, onPress, disabled }: { icon: FeatherName; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => ({
      flex: 1, aspectRatio: 1.15, borderRadius: radius.lg, backgroundColor: palette.fill,
      alignItems: 'center', justifyContent: 'center', gap: space.sm, padding: space.sm,
      opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
    })}>
      <Feather name={icon} size={22} color={palette.ink} />
      <Text style={[typeScale.footnote, { color: palette.ink, textAlign: 'center', fontWeight: '600' }]}>{label}</Text>
    </Pressable>
  );
}

// ---- Plan card (paywall) ------------------------------------
export function PlanCard({ title, price, unit, badge, selected, onPress }: {
  title: string; price: string; unit?: string; badge?: string; selected?: boolean; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={{
      borderRadius: radius.md, padding: space.lg, marginBottom: space.md,
      backgroundColor: selected ? palette.accent : palette.surface,
      borderWidth: selected ? 2 : 1, borderColor: selected ? palette.accent : palette.hairline,
      flexDirection: 'row', alignItems: 'center', gap: space.md,
    }}>
      <Feather name={selected ? 'check-circle' : 'circle'} size={22} color={selected ? '#FFFFFF' : palette.inkFaint} />
      <View style={{ flex: 1 }}>
        <Text style={[typeScale.headline, { color: selected ? '#FFFFFF' : palette.ink }]}>{title}</Text>
        {unit ? <Text style={[typeScale.footnote, { color: selected ? 'rgba(255,255,255,.76)' : palette.inkMuted }]}>{unit}</Text> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {badge ? (
          <View style={{ backgroundColor: palette.accent, borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 2, marginBottom: space.xs }}>
            <Text style={[typeScale.caption, { color: palette.onAccent }]}>{badge}</Text>
          </View>
        ) : null}
        <Text style={[typeScale.callout, { color: selected ? '#FFFFFF' : palette.ink }]}>{price}</Text>
      </View>
    </Pressable>
  );
}

// ---- Empty state -----------------------------------------
export function EmptyState({ icon, title, message, action }: {
  icon: FeatherName; title: string; message?: string; action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: space.xxxl, gap: space.md }}>
      <View style={{ width: 56, height: 56, borderRadius: radius.md, backgroundColor: palette.fill, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={24} color={palette.inkMuted} />
      </View>
      <T variant="headline" center>{title}</T>
      {message ? <T variant="footnote" color={palette.inkMuted} center style={{ maxWidth: 260 }}>{message}</T> : null}
      {action ? <Button title={action.label} onPress={action.onPress} variant="primary" style={{ marginTop: space.sm, alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

// ---- Scan line (processing) -----------------------------
// Kapsayıcıyı absolute-fill kaplar ve gerçek yüksekliğini kendi ölçer; çizgi
// görselin tam üst kenarından tam alt kenarına gidip döner. Sahte yüzde yok.
const SCAN_GLOW = 28;
export function ScanLine(_props: { height?: number }) {
  const y = useRef(new Animated.Value(0)).current;
  const [boxHeight, setBoxHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setReduceMotion(value); });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; sub.remove(); };
  }, []);

  useEffect(() => {
    if (reduceMotion || boxHeight <= 0) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(y, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => { loop.stop(); y.setValue(0); };
  }, [reduceMotion, boxHeight, y]);

  const onLayout = (event: LayoutChangeEvent) => setBoxHeight(event.nativeEvent.layout.height);

  const line = (
    <View style={{ height: SCAN_GLOW * 2, marginTop: -SCAN_GLOW, alignItems: 'center', justifyContent: 'center' }}>
      <LinearGradient
        colors={['rgba(86,84,168,0)', 'rgba(120,110,240,0.28)', 'rgba(86,84,168,0)']}
        style={{ position: 'absolute', left: 0, right: 0, height: SCAN_GLOW * 2, borderRadius: SCAN_GLOW }}
      />
      <LinearGradient
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        colors={['rgba(97,90,224,0)', 'rgba(120,110,240,0.85)', '#FFFFFF', 'rgba(120,110,240,0.85)', 'rgba(97,90,224,0)']}
        style={{ height: 2, left: 0, right: 0, borderRadius: 1 }}
      />
    </View>
  );

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {boxHeight <= 0 ? null : reduceMotion ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: boxHeight / 2 }}>{line}</View>
      ) : (
        <Animated.View
          style={{
            position: 'absolute', left: 0, right: 0, top: 0,
            transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, boxHeight] }) }],
          }}
        >
          {line}
        </Animated.View>
      )}
    </View>
  );
}

// ---- Before / after slider -----------------------------
// AFTER görsel tam alanı kaplayan alt katman; BEFORE görsel soldan tutacağa
// kadar kırpılan üst katman. Tutacak sola → daha çok AFTER, sağa → daha çok
// BEFORE. İki görsel de kapsayıcı boyutunda ve aynı resizeMode ile çizilir;
// BEFORE fotoğrafı wrapper daralırken yeniden ölçeklenmez.
export function BeforeAfterSlider({ beforeUri, afterUri, beforeLabel, afterLabel }: {
  beforeUri: string; afterUri: string; beforeLabel: string; afterLabel: string;
}) {
  const [width, setWidth] = useState(0);
  const [handle, setHandle] = useState(0);
  const widthRef = useRef(0);
  const handleRef = useRef(0);
  handleRef.current = handle;

  const move = (x: number) => { const next = clampSliderHandle(x, widthRef.current); handleRef.current = next; setHandle(next); };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => move(event.nativeEvent.locationX),
      onPanResponderMove: (event) => move(event.nativeEvent.locationX),
    }),
  ).current;

  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    widthRef.current = next;
    setWidth(next);
    if (handleRef.current === 0 || handleRef.current > next) move(next / 2);
  };

  const pct = width > 0 ? Math.round((handle / width) * 100) : 50;

  return (
    <View
      onLayout={onLayout}
      {...responder.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel={`${beforeLabel} / ${afterLabel}`}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        const step = widthRef.current / 10;
        if (event.nativeEvent.actionName === 'increment') move(handleRef.current + step);
        if (event.nativeEvent.actionName === 'decrement') move(handleRef.current - step);
      }}
      style={{ width: '100%', aspectRatio: 0.92, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.fill, ...shadow.card }}
    >
      {width > 0 && (
        <>
          <Image source={{ uri: afterUri }} style={{ position: 'absolute', width, height: '100%' }} resizeMode="cover" />
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: handle, overflow: 'hidden' }}>
            <Image source={{ uri: beforeUri }} style={{ width, height: '100%' }} resizeMode="cover" />
          </View>
          <View style={{ position: 'absolute', left: 10, top: 10, backgroundColor: 'rgba(23,0,64,.72)', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 }}><Text style={[typeScale.caption, { color: '#FFF' }]}>{beforeLabel}</Text></View>
          <View style={{ position: 'absolute', right: 10, top: 10, backgroundColor: 'rgba(255,255,255,.92)', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5 }}><Text style={[typeScale.caption, { color: palette.accent }]}>{afterLabel}</Text></View>
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: handle, width: 2, marginLeft: -1, backgroundColor: '#FFF' }}>
            <View style={{ position: 'absolute', top: '50%', left: -21, marginTop: -21, width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', ...shadow.card }}>
              <Feather name="chevron-left" size={15} color={palette.accent} />
              <Feather name="chevron-right" size={15} color={palette.accent} />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

// ---- Segmented control ---------------------------------
export function SegmentedControl<V extends string>({ options, value, onChange }: {
  options: { value: V; label: string }[]; value: V; onChange: (v: V) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={{
            borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm,
            backgroundColor: active ? palette.ink : palette.fill,
          }}>
            <Text style={[typeScale.footnote, { color: active ? palette.onAccent : palette.inkMuted, fontWeight: '600' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ---- Tab bar --------------------------------------------
export type TabKey = 'home' | 'tools' | 'gallery' | 'account';
const TAB_ICON: Record<TabKey, FeatherName> = { home: 'home', tools: 'grid', gallery: 'image', account: 'user' };
export function TabBar({ active, labels, onChange }: {
  active: TabKey; labels: Record<TabKey, string>; onChange: (k: TabKey) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{
      flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.hairline,
      backgroundColor: palette.bg, paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.sm),
    }}>
      {(Object.keys(TAB_ICON) as TabKey[]).map((k) => {
        const on = k === active;
        return (
          <Pressable key={k} onPress={() => onChange(k)} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <Feather name={TAB_ICON[k]} size={22} color={on ? palette.accent : palette.inkFaint} />
            <Text style={[typeScale.caption, { color: on ? palette.accent : palette.inkFaint }]}>{labels[k]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
