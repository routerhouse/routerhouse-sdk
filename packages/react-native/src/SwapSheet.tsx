// A native swap sheet (Modal + View + TextInput), never a web view. It never signs: pass a `sender` that hands each
// transaction to the user's wallet (WalletConnect, a wallet SDK, the Gully Wallet), and the wallet asks the user.
import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Modal, Pressable, Text, TextInput, View, ActivityIndicator } from 'react-native';
import { RouterHouse, executeOrder, isEvmChain, tokensFor, chainName, FALLBACK_CHAINS, type ChainIdentity, type Address, type Quote, type TokenInfo, type TransactionSender, type Hex } from '@routerhouse/sdk';
import { amountRaw, factsOf, THEMES } from './model.js';
import { ROUTERHOUSE_HOME, ROUTERHOUSE_MARK } from './mark.js';

export interface SwapSheetProps {
  visible: boolean;
  onClose(): void;
  chainId: number;
  taker: Address | null;
  sender: TransactionSender | null;
  sell?: TokenInfo;
  buy?: TokenInfo;
  client?: RouterHouse;
  theme?: 'dark' | 'light';
  /** Your 0x wallet: 10 % of RouterHouse's own router fee on swaps made here is booked to it. The user pays nothing extra. */
  referral?: Address;
  onSent?(hash: Hex): void;
}

export function SwapSheet(p: SwapSheetProps) {
  const t = THEMES[p.theme ?? 'dark'];
  const client = useMemo(() => p.client ?? new RouterHouse(), [p.client]);
  // The chain list comes from the API (/v1/chains), so a chain RouterHouse adds works without an app update.
  const [chains, setChains] = useState<readonly ChainIdentity[]>(FALLBACK_CHAINS);
  useEffect(() => { let on = true; client.getChains().then((c) => { if (on) setChains(c.filter(isEvmChain)); }).catch(() => {}); return () => { on = false; }; }, [client]);
  const list = tokensFor(p.chainId, chains);
  const sell = p.sell ?? list[0];
  const buy = p.buy ?? list[1];
  const [text, setText] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const raw = sell ? amountRaw(text, sell) : null;

  useEffect(() => {
    setQuote(null);
    if (!raw || !sell || !buy) return;
    const ac = new AbortController();
    const id = setTimeout(() => {
      client.quote({ chainId: p.chainId, inputToken: sell.address, outputToken: buy.address, amount: raw }, ac.signal)
        .then((q) => { setQuote(q); setMsg(''); }).catch((e: Error) => { if (!ac.signal.aborted) setMsg(e.message); });
    }, 400);
    return () => { ac.abort(); clearTimeout(id); };
  }, [raw?.toString(), sell?.address, buy?.address, p.chainId]);

  const f = quote && buy ? factsOf(quote, buy) : null;
  const go = async () => {
    if (!raw || !p.taker || !p.sender || !sell || !buy) return;
    setBusy(true);
    try {
      const { hash } = await executeOrder(client, p.sender, { chainId: p.chainId, inputToken: sell.address, outputToken: buy.address, amount: raw, taker: p.taker, referral: p.referral }, {
        onStep: (s) => setMsg(s.kind === 'approval' ? 'Approve in your wallet…' : 'Confirm the swap in your wallet…'),
      });
      setMsg('Swap sent.');
      p.onSent?.(hash);
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };

  const row = (a: string, b: string) => (
    <View key={a} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 20 }}><Text style={{ color: t.muted, fontSize: 12 }}>{a}</Text><Text style={{ color: t.ink2, fontSize: 12 }}>{b}</Text></View>
  );
  return (
    <Modal visible={p.visible} animationType="slide" transparent onRequestClose={p.onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <View style={{ backgroundColor: t.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 }}>
            <Text style={{ color: t.ink, fontSize: 16, fontWeight: '600' }}>Swap on {chainName(p.chainId, chains)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={p.onClose} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: t.muted, fontSize: 18 }}>×</Text></Pressable>
          </View>
          <View style={{ backgroundColor: t.surface2, borderRadius: 12, padding: 12 }}>
            <Text style={{ color: t.muted, fontSize: 12 }}>You sell ({sell?.symbol})</Text>
            <TextInput value={text} onChangeText={setText} keyboardType="decimal-pad" placeholder="0.0" placeholderTextColor={t.muted} style={{ color: t.ink, fontSize: 24, minHeight: 44 }} accessibilityLabel="Amount you sell" />
          </View>
          <View style={{ backgroundColor: t.surface2, borderRadius: 12, padding: 12 }}>
            <Text style={{ color: t.muted, fontSize: 12 }}>You get about ({buy?.symbol})</Text>
            <Text style={{ color: t.ink, fontSize: 24, minHeight: 44 }}>{f ? f.out : '0.0'}</Text>
          </View>
          {f ? <View style={{ gap: 4 }}>{[row('At least', f.atLeast), row('Price protection', f.protection), row('Route', f.route), row('Router fee', f.routerFee)]}</View> : null}
          {f ? <View style={{ gap: 2 }}>{f.venues.map((v) => row((v.chosen ? '> ' : '  ') + v.name, `${v.out}  ${v.note}`))}</View> : null}
          {f ? <View style={{ gap: 4 }}>{f.checks.map((c, i) => <Text key={i} style={{ color: c.level === 'bad' ? t.down : t.ink2, fontSize: 12 }}>{c.level === 'bad' ? '! ' : c.level === 'warn' ? '~ ' : ''}{c.text}</Text>)}</View> : null}
          {f && !f.tradable ? <Text style={{ color: t.down, fontSize: 13 }}>Not tradable: {f.blockedReason}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy || !quote || !p.sender || !p.taker || (f !== null && !f.tradable)} onPress={go}
            style={{ minHeight: 48, borderRadius: 12, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', opacity: busy || !quote || !p.sender || (f !== null && !f.tradable) ? 0.5 : 1 }}>
            {busy ? <ActivityIndicator color={t.onAccent} /> : <Text style={{ color: t.onAccent, fontWeight: '600' }}>{!p.sender || !p.taker ? 'Connect a wallet' : !quote ? 'Enter an amount' : f && !f.tradable ? 'Not tradable' : 'Swap'}</Text>}
          </Pressable>
          {msg ? <Text style={{ color: t.ink2, fontSize: 13 }}>{msg}</Text> : null}
          <Text style={{ color: t.muted, fontSize: 12 }}>Your wallet signs every step.</Text>
          <Pressable accessibilityRole="link" accessibilityLabel="Routed by RouterHouse. Opens routerhouse.xyz" onPress={() => { Linking.openURL(ROUTERHOUSE_HOME).catch(() => {}); }}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Image source={{ uri: ROUTERHOUSE_MARK }} style={{ width: 20, height: 20, borderRadius: 4 }} />
            <Text style={{ color: t.ink2, fontSize: 12 }}>Routed by RouterHouse</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
