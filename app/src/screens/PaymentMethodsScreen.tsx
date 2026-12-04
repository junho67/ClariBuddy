import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text, TextInput } from '../components/ui/Text';
import { Icon } from '../components/ui/Icon';
import { PayLogo } from '../components/ui/PayLogo';
import {
  addCard,
  addPayPal,
  BILLING_MODE,
  cardBrand,
  cardProblem,
  methodDetail,
  methodExpired,
  methodLabel,
  removeMethod,
  setDefaultMethod,
  useBilling,
  type PayMethod,
} from '../billing/billing';
import { useT } from '../i18n';
import { colors, radius, space, DISPLAY } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'PaymentMethods'>;

/**
 * Saved ways to pay.
 *
 * Laid out after the shadcn "Payment Methods" block: a title with an
 * Add New button, then one bordered row per method with a radio for the
 * default, the brand's mark, its name and expiry, and a ⋮ menu. It is drawn
 * in that block's dark theme, which is this app's own black and hairlines.
 */
export function PaymentMethodsScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const billing = useBilling();
  const [adding, setAdding] = useState(false);
  const [menuFor, setMenuFor] = useState<PayMethod | null>(null);
  const picking = !!route.params?.pick;

  const choose = async (m: PayMethod) => {
    await setDefaultMethod(m.id);
    if (picking) navigation.goBack();
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space(2), paddingBottom: insets.bottom + space(8) }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10} style={styles.back} accessibilityRole="button" accessibilityLabel={t('Back')}>
          <Icon name="back" size={20} color={colors.textHi} weight={2.4} />
        </Pressable>

        <View style={styles.head}>
          <Text style={styles.title}>{t('Payment Methods')}</Text>
          <Pressable onPress={() => setAdding(true)} accessibilityRole="button">
            {({ pressed }) => (
              <View style={[styles.addBtn, pressed && { opacity: 0.8 }]}>
                <Icon name="plus" size={16} color="#0A0A0A" weight={2.4} />
                <Text style={styles.addBtnText}>{t('Add New')}</Text>
              </View>
            )}
          </Pressable>
        </View>

        {billing.ready && billing.methods.length === 0 && (
          <Pressable onPress={() => setAdding(true)} accessibilityRole="button">
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Icon name="card" size={24} color={colors.textMid} weight={1.8} />
              </View>
              <Text style={styles.emptyTitle}>{t('No payment method yet')}</Text>
              <Text style={styles.emptyBody}>{t('Add a card or PayPal to unlock Plus or book a lesson.')}</Text>
            </View>
          </Pressable>
        )}

        <View style={styles.list}>
          {billing.methods.map((m) => {
            const isDefault = m.id === billing.defaultMethodId;
            const expired = methodExpired(m);
            return (
              <Pressable key={m.id} onPress={() => void choose(m)} accessibilityRole="radio" accessibilityState={{ checked: isDefault }}>
                {({ pressed }) => (
                  <View style={[styles.row, isDefault && styles.rowOn, pressed && { backgroundColor: '#141414' }]}>
                    <View style={[styles.radio, isDefault && styles.radioOn]}>{isDefault && <View style={styles.radioDot} />}</View>
                    <PayLogo brand={m.brand} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1}>
                          {methodLabel(m)}
                        </Text>
                        {isDefault && (
                          <View style={styles.badge}>
                            <Text style={styles.badgeText}>{t('Default')}</Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.detail, expired && { color: colors.danger }]} numberOfLines={1}>
                        {m.brand === 'paypal' ? methodDetail(m) : expired ? t('Expired {date}', { date: methodDetail(m) }) : t('Expires {date}', { date: methodDetail(m) })}
                      </Text>
                    </View>
                    <Pressable onPress={() => setMenuFor(m)} hitSlop={12} style={styles.kebab} accessibilityRole="button" accessibilityLabel={t('More options')}>
                      <Icon name="more" size={18} color={colors.textHi} />
                    </Pressable>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.note}>
          <Icon name="shield" size={16} color={colors.textMid} weight={1.9} />
          <Text style={styles.noteText}>
            {BILLING_MODE === 'test'
              ? t('Test mode: nothing is charged. Only the last four digits are kept, on this phone.')
              : t('Only the last four digits are kept, on this phone.')}
          </Text>
        </View>
      </ScrollView>

      {/* ⋮ menu for one method. */}
      <Modal visible={!!menuFor} transparent animationType="fade" onRequestClose={() => setMenuFor(null)}>
        <Pressable style={styles.scrim} onPress={() => setMenuFor(null)}>
          <View style={[styles.menu, { marginBottom: insets.bottom + space(4) }]}>
            {menuFor && <Text style={styles.menuTitle}>{methodLabel(menuFor)}</Text>}
            {menuFor && menuFor.id !== billing.defaultMethodId && (
              <MenuItem
                icon="check"
                label={t('Set as default')}
                onPress={() => {
                  void setDefaultMethod(menuFor.id);
                  setMenuFor(null);
                }}
              />
            )}
            <MenuItem
              icon="trash"
              label={t('Remove')}
              danger
              onPress={() => {
                if (menuFor) void removeMethod(menuFor.id);
                setMenuFor(null);
              }}
            />
            <MenuItem icon="close" label={t('Cancel')} onPress={() => setMenuFor(null)} />
          </View>
        </Pressable>
      </Modal>

      <AddMethodSheet visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

function MenuItem({ icon, label, danger, onPress }: { icon: 'check' | 'trash' | 'close'; label: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: '#1F1F1F' }]}>
      <Icon name={icon} size={18} color={danger ? colors.danger : colors.textHi} weight={2} />
      <Text style={[styles.menuLabel, danger && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

const groupDigits = (digits: string, amex: boolean) =>
  amex
    ? [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ')
    : (digits.match(/.{1,4}/g) ?? []).join(' ');

/** The Add New sheet: a card, or a PayPal address. */
function AddMethodSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<'card' | 'paypal'>('card');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [email, setEmail] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const digits = number.replace(/\D/g, '');
  const brand = cardBrand(digits);
  const problem = cardProblem({ number, expiry, cvc });
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const close = () => {
    setNumber('');
    setExpiry('');
    setCvc('');
    setEmail('');
    setTried(false);
    setBusy(false);
    onClose();
  };

  const save = async () => {
    setTried(true);
    if (kind === 'card' ? problem : !emailOk) return;
    setBusy(true);
    if (kind === 'card') await addCard({ number, expiry, cvc });
    else await addPayPal(email);
    close();
  };

  const onExpiry = (text: string) => {
    const d = text.replace(/\D/g, '').slice(0, 4);
    setExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
  };

  const message =
    kind === 'card'
      ? problem === 'number'
        ? t('Check the card number.')
        : problem === 'expiry'
          ? t('Check the expiry date (MM/YY).')
          : problem === 'cvc'
            ? t('Check the security code.')
            : null
      : emailOk
        ? null
        : t('Enter the email address of your PayPal account.');

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.sheet} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.sheetContent, { paddingBottom: insets.bottom + space(6) }]}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{t('Add payment method')}</Text>
            <Pressable onPress={close} hitSlop={12} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel={t('Close')}>
              <Icon name="close" size={18} color={colors.textHi} weight={2.2} />
            </Pressable>
          </View>

          <View style={styles.kinds}>
            {(['card', 'paypal'] as const).map((k) => (
              <Pressable key={k} onPress={() => setKind(k)} style={[styles.kind, kind === k && styles.kindOn]} accessibilityRole="tab" accessibilityState={{ selected: kind === k }}>
                <Text style={[styles.kindText, kind === k && styles.kindTextOn]}>{k === 'card' ? t('Card') : 'PayPal'}</Text>
              </Pressable>
            ))}
          </View>

          {kind === 'card' ? (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>{t('Card number')}</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={groupDigits(digits, brand === 'amex')}
                    onChangeText={(v) => setNumber(v.replace(/\D/g, '').slice(0, brand === 'amex' ? 15 : 16))}
                    keyboardType="number-pad"
                    placeholder="1234 5678 9012 3456"
                    placeholderTextColor={colors.textLow}
                    autoComplete="cc-number"
                    textContentType="creditCardNumber"
                    style={styles.inputFlex}
                    accessibilityLabel={t('Card number')}
                  />
                  {brand && <PayLogo brand={brand} width={38} />}
                </View>
              </View>
              <View style={styles.two}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>{t('Expiry')}</Text>
                  <TextInput
                    value={expiry}
                    onChangeText={onExpiry}
                    keyboardType="number-pad"
                    placeholder="MM/YY"
                    placeholderTextColor={colors.textLow}
                    autoComplete="cc-exp"
                    style={styles.input}
                    accessibilityLabel={t('Expiry')}
                  />
                </View>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={styles.label}>{t('Security code')}</Text>
                  <TextInput
                    value={cvc}
                    onChangeText={(v) => setCvc(v.replace(/\D/g, '').slice(0, 4))}
                    keyboardType="number-pad"
                    placeholder="CVC"
                    placeholderTextColor={colors.textLow}
                    secureTextEntry
                    autoComplete="cc-csc"
                    style={styles.input}
                    accessibilityLabel={t('Security code')}
                  />
                </View>
              </View>
            </>
          ) : (
            <View style={styles.field}>
              <Text style={styles.label}>{t('PayPal email')}</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="you@example.com"
                placeholderTextColor={colors.textLow}
                autoComplete="email"
                style={styles.input}
                accessibilityLabel={t('PayPal email')}
              />
            </View>
          )}

          {tried && message && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {message}
            </Text>
          )}

          <Pressable onPress={() => void save()} disabled={busy} accessibilityRole="button">
            {({ pressed }) => (
              <View style={[styles.saveBtn, (pressed || busy) && { opacity: 0.8 }]}>
                <Text style={styles.saveText}>{kind === 'card' ? t('Save card') : t('Save PayPal')}</Text>
              </View>
            )}
          </Pressable>

          {BILLING_MODE === 'test' && kind === 'card' && (
            <Text style={styles.hint}>{t('Test mode: try 4242 4242 4242 4242, any future date, any code.')}</Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** shadcn's dark neutrals: near-black ground, #262626 hairlines, white primary. */
const BORDER = '#262626';
const MUTED = '#A1A1A1';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space(5), gap: space(5) },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardHi, alignItems: 'center', justifyContent: 'center' },

  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(3) },
  title: { flex: 1, fontFamily: DISPLAY, fontSize: 28, lineHeight: 33, fontWeight: '800', letterSpacing: -0.6, color: colors.textHi },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: space(2), height: 40, paddingHorizontal: space(4), borderRadius: radius.md, backgroundColor: '#FAFAFA' },
  addBtnText: { fontSize: 14, fontWeight: '700', color: '#0A0A0A' },

  list: { gap: space(3) },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3.5),
    minHeight: 78,
    paddingVertical: space(4),
    paddingLeft: space(4),
    paddingRight: space(2),
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: '#0A0A0A',
  },
  rowOn: { borderColor: '#525252' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#525252', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: '#FAFAFA', borderWidth: 2 },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FAFAFA' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  name: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: '#FAFAFA' },
  badge: { paddingHorizontal: space(2), height: 20, borderRadius: radius.pill, backgroundColor: '#262626', justifyContent: 'center' },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#FAFAFA' },
  detail: { fontSize: 14, fontWeight: '500', color: MUTED },
  kebab: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  empty: { alignItems: 'center', gap: space(2), padding: space(6), borderRadius: radius.lg, borderWidth: 1, borderColor: BORDER, borderStyle: 'dashed' },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#171717', alignItems: 'center', justifyContent: 'center', marginBottom: space(1) },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#FAFAFA' },
  emptyBody: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: MUTED, textAlign: 'center' },

  note: { flexDirection: 'row', gap: space(2), alignItems: 'flex-start' },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '500', color: MUTED },

  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', paddingHorizontal: space(4) },
  menu: { borderRadius: radius.xl, borderWidth: 1, borderColor: BORDER, backgroundColor: '#141414', paddingVertical: space(2), overflow: 'hidden' },
  menuTitle: { fontSize: 13, fontWeight: '600', color: MUTED, paddingHorizontal: space(4), paddingVertical: space(2) },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: space(3), minHeight: 50, paddingHorizontal: space(4) },
  menuLabel: { fontSize: 16, fontWeight: '600', color: '#FAFAFA' },

  sheet: { flex: 1, backgroundColor: '#0A0A0A' },
  sheetContent: { padding: space(5), gap: space(4) },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontFamily: DISPLAY, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, color: '#FAFAFA' },
  sheetClose: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1F1F1F', alignItems: 'center', justifyContent: 'center' },
  kinds: { flexDirection: 'row', padding: 4, borderRadius: radius.md + 2, backgroundColor: '#171717' },
  kind: { flex: 1, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  kindOn: { backgroundColor: '#0A0A0A', borderWidth: 1, borderColor: BORDER },
  kindText: { fontSize: 14, fontWeight: '600', color: MUTED },
  kindTextOn: { color: '#FAFAFA' },
  field: { gap: space(2) },
  two: { flexDirection: 'row', gap: space(3) },
  label: { fontSize: 14, fontWeight: '600', color: '#FAFAFA' },
  input: { height: 48, paddingHorizontal: space(3.5), borderRadius: radius.md, borderWidth: 1, borderColor: BORDER, color: '#FAFAFA', fontSize: 16, backgroundColor: '#0A0A0A' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), height: 48, paddingHorizontal: space(3.5), borderRadius: radius.md, borderWidth: 1, borderColor: BORDER },
  inputFlex: { flex: 1, color: '#FAFAFA', fontSize: 16, padding: 0 },
  error: { fontSize: 14, fontWeight: '600', color: colors.danger },
  saveBtn: { height: 48, borderRadius: radius.md, backgroundColor: '#FAFAFA', alignItems: 'center', justifyContent: 'center', marginTop: space(1) },
  saveText: { fontSize: 15, fontWeight: '700', color: '#0A0A0A' },
  hint: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: MUTED, textAlign: 'center' },
});
