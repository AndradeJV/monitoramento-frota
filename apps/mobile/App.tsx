import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  clearConfig,
  flush,
  getConfig,
  giveConsent,
  hasConsent,
  isOnShift,
  lastSync,
  pairDevice,
  parsePairingUrl,
  queueSize,
  startShift,
  stopShift,
  type Config,
} from './src/tracking';

export default function App() {
  const [config, setConfig] = useState<Config | null | undefined>(undefined);

  useEffect(() => {
    getConfig().then(setConfig);
  }, []);

  // QR code do painel → câmera do celular → abre o app com frotamotorista://pair?...
  useEffect(() => {
    const handle = (url: string | null | undefined) => {
      const link = url ? parsePairingUrl(url) : null;
      if (!link) return;
      const host = link.server.replace(/^https?:\/\//, '');
      // Confirmação: um QR malicioso poderia apontar para outro servidor.
      Alert.alert(
        'Parear este celular?',
        `Servidor: ${host}\nCódigo: ${link.code}\n\nSe já havia um veículo configurado, ele será substituído.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Parear',
            onPress: async () => {
              await stopShift();
              const r = await pairDevice(link.server, link.code);
              if (r.ok) {
                setConfig(r.config);
                Alert.alert('Pronto!', `Celular pareado com ${r.config.vehicleName ?? 'o veículo'}.`);
              } else {
                Alert.alert('Não foi possível parear', r.error);
              }
            },
          },
        ],
      );
    };
    Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener('url', (e) => handle(e.url));
    return () => sub.remove();
  }, []);

  if (config === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      {config ? (
        <ShiftScreen
          config={config}
          onUnpair={async () => {
            await stopShift();
            await clearConfig();
            setConfig(null);
          }}
        />
      ) : (
        <PairScreen onPaired={setConfig} />
      )}
    </View>
  );
}

function PairScreen({ onPaired }: { onPaired: (c: Config) => void }) {
  const [serverUrl, setServerUrl] = useState('http://');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /^https?:\/\/.+/.test(serverUrl) && code.replace(/[^A-Za-z0-9]/g, '').length === 8;

  async function submit() {
    setBusy(true);
    setError(null);
    const r = await pairDevice(serverUrl, code);
    setBusy(false);
    if (r.ok) onPaired(r.config);
    else setError(r.error);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Parear com o veículo</Text>
      <Text style={styles.muted}>
        Peça à central para gerar o QR code do veículo e aponte a câmera do celular para ele. O app
        se configura sozinho.
      </Text>
      <Text style={[styles.muted, { marginTop: 8 }]}>Sem câmera? Digite os dados abaixo:</Text>
      <Text style={styles.label}>Endereço do servidor</Text>
      <TextInput
        style={styles.input}
        value={serverUrl}
        onChangeText={setServerUrl}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      <Text style={styles.label}>Código de pareamento</Text>
      <TextInput
        style={[styles.input, styles.codeInput]}
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        placeholder="ABCD-1234"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={9}
      />
      {error && <Text style={styles.error}>{error}</Text>}
      <Pressable
        style={[styles.button, (!valid || busy) && styles.buttonDisabled]}
        disabled={!valid || busy}
        onPress={submit}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Parear</Text>}
      </Pressable>
    </View>
  );
}

function ShiftScreen({ config, onUnpair }: { config: Config; onUnpair: () => void }) {
  const [onShift, setOnShift] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(0);
  const [synced, setSynced] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setOnShift(await isOnShift());
    setPending(await queueSize());
    setSynced(await lastSync());
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') flush().then((r) => setError(r.error ?? null)).then(refresh);
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [refresh]);

  const [consent, setConsent] = useState<boolean | null>(null);
  useEffect(() => {
    hasConsent().then(setConsent);
  }, []);

  async function toggle() {
    setBusy(true);
    try {
      if (onShift) {
        await stopShift();
      } else {
        const r = await startShift();
        if (!r.ok) {
          Alert.alert(
            'Permissão necessária',
            r.reason === 'background'
              ? 'Para rastrear com a tela bloqueada, permita a localização "Sempre" nas configurações.'
              : 'O app precisa da sua localização para funcionar.',
            [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Abrir configurações', onPress: () => Linking.openSettings() },
            ],
          );
        }
      }
    } finally {
      setBusy(false);
      refresh();
    }
  }

  // LGPD: antes do primeiro turno, o motorista vê o que é coletado e aceita.
  if (consent === false && !onShift) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Antes de começar</Text>
        <Text style={styles.paragraph}>
          Durante o turno, este app envia à central da prefeitura a <Text style={styles.bold}>localização do veículo</Text>{' '}
          (posição, velocidade e horário).
        </Text>
        <Text style={styles.paragraph}>
          • A localização só é enviada entre <Text style={styles.bold}>Iniciar turno</Text> e{' '}
          <Text style={styles.bold}>Encerrar turno</Text>.{'\n'}• O app não acessa contatos, fotos ou mensagens.{'\n'}• Os
          dados servem para gestão da frota pública e são apagados automaticamente após o prazo da prefeitura.
        </Text>
        <Pressable onPress={() => Linking.openURL(`${config.serverUrl}/privacidade`)}>
          <Text style={styles.linkBlue}>Ler a política de privacidade completa</Text>
        </Pressable>
        <Pressable
          style={styles.button}
          onPress={async () => {
            await giveConsent();
            setConsent(true);
          }}
        >
          <Text style={styles.buttonText}>Entendi e concordo</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {config.vehicleName && (
        <Text style={styles.vehicle}>
          {config.vehicleName}
          {config.plate ? ` · ${config.plate}` : ''}
        </Text>
      )}
      <Text style={styles.title}>{onShift ? 'Turno em andamento' : 'Fora de turno'}</Text>
      <View style={[styles.badge, onShift ? styles.badgeOn : styles.badgeOff]}>
        <Text style={styles.badgeText}>
          {onShift ? '● Compartilhando localização' : '○ Localização desligada'}
        </Text>
      </View>

      <Pressable
        style={[styles.bigButton, onShift ? styles.stop : styles.start]}
        onPress={toggle}
        disabled={busy}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.bigButtonText}>{onShift ? 'Encerrar turno' : 'Iniciar turno'}</Text>
        )}
      </Pressable>

      <Text style={styles.muted}>
        Última sincronização: {synced ? new Date(synced).toLocaleTimeString('pt-BR') : '—'}
      </Text>
      {pending > 0 && <Text style={styles.muted}>{pending} posições aguardando sinal</Text>}
      {error && <Text style={styles.error}>Erro: {error}</Text>}

      <Pressable
        onPress={() =>
          Alert.alert('Desvincular dispositivo?', 'O turno será encerrado.', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Desvincular', style: 'destructive', onPress: onUnpair },
          ])
        }
      >
        <Text style={styles.link}>Desvincular dispositivo</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6', justifyContent: 'center', padding: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  vehicle: { fontSize: 15, fontWeight: '600', color: '#1D4ED8' },
  codeInput: { fontSize: 22, letterSpacing: 4, textAlign: 'center', fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginTop: 4 },
  muted: { fontSize: 14, color: '#6B7280' },
  error: { fontSize: 14, color: '#B91C1C' },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  button: { backgroundColor: '#1D4ED8', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 8 },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  badgeOn: { backgroundColor: '#DCFCE7' },
  badgeOff: { backgroundColor: '#E5E7EB' },
  badgeText: { fontSize: 13, fontWeight: '600', color: '#111827' },
  bigButton: { borderRadius: 14, paddingVertical: 22, alignItems: 'center', marginVertical: 8 },
  start: { backgroundColor: '#16A34A' },
  stop: { backgroundColor: '#DC2626' },
  bigButtonText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  paragraph: { fontSize: 15, lineHeight: 22, color: '#374151' },
  bold: { fontWeight: '700' },
  linkBlue: { color: '#1D4ED8', textDecorationLine: 'underline', fontSize: 15 },
  link: { color: '#6B7280', textAlign: 'center', marginTop: 12, textDecorationLine: 'underline' },
});
