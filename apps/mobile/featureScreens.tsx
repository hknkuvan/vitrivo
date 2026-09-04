import { Feather } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { l, appLanguage } from './localization';
import { palette, radius, space } from './theme';
import { Button, Card, Field, Option, Screen, ScreenHeader, T } from './ui';
import { requestJSON, type PickedImage, type QualityReport, type Scene } from './lib';

type EditorValues = { brightness: number; saturation: number; warmth: number; sharpness: number };
type ExportPreset = 'square_1080' | 'portrait_4_5' | 'story_9_16' | 'marketplace_2000';

export function AdvancedEditorScreen({ imageUri, busy, onBack, onApply }: { imageUri: string; busy: boolean; onBack: () => void; onApply: (values: EditorValues) => Promise<void> }) {
  const [values, setValues] = useState<EditorValues>({ brightness: 1, saturation: 1, warmth: 0, sharpness: 0 });
  const controls: { key: keyof EditorValues; label: string; step: number; min: number; max: number }[] = [
    { key: 'brightness', label: l('Parlaklık', 'Brightness'), step: 0.05, min: 0.5, max: 1.5 },
    { key: 'saturation', label: l('Doygunluk', 'Saturation'), step: 0.1, min: 0, max: 2 },
    { key: 'warmth', label: l('Sıcaklık', 'Warmth'), step: 0.1, min: -1, max: 1 },
    { key: 'sharpness', label: l('Keskinlik', 'Sharpness'), step: 0.2, min: 0, max: 2 },
  ];
  return <Screen footer={<Button title={l('Düzenlemeyi Uygula', 'Apply Adjustments')} onPress={() => void onApply(values)} loading={busy} />}>
    <ScreenHeader title={l('İleri Düzey Editör', 'Advanced Editor')} subtitle={l('Işık ve renk ayarları sunucuda gerçek görsele uygulanır.', 'Lighting and color adjustments are applied to the real image on the server.')} onBack={onBack} />
    <Image source={{ uri: imageUri }} style={{ width: '100%', aspectRatio: 1, borderRadius: radius.lg, backgroundColor: palette.fill }} resizeMode="contain" />
    <Card style={{ marginTop: space.lg }}>
      {controls.map((control) => <View key={control.key} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: space.sm, gap: space.md }}>
        <T variant="callout" style={{ flex: 1 }}>{control.label}</T>
        <Pressable onPress={() => setValues((current) => ({ ...current, [control.key]: Math.max(control.min, +(current[control.key] - control.step).toFixed(2)) }))} style={roundButton}><Feather name="minus" size={18} color={palette.ink} /></Pressable>
        <T variant="footnote" center style={{ width: 42 }}>{values[control.key].toFixed(1)}</T>
        <Pressable onPress={() => setValues((current) => ({ ...current, [control.key]: Math.min(control.max, +(current[control.key] + control.step).toFixed(2)) }))} style={roundButton}><Feather name="plus" size={18} color={palette.ink} /></Pressable>
      </View>)}
    </Card>
  </Screen>;
}

export function ExportSizesScreen({ imageUri, busy, onBack, onExport }: { imageUri: string; busy: boolean; onBack: () => void; onExport: (presets: ExportPreset[]) => Promise<void> }) {
  const choices: { id: ExportPreset; title: string }[] = [
    { id: 'square_1080', title: '1080 × 1080 · 1:1' }, { id: 'portrait_4_5', title: '1080 × 1350 · 4:5' },
    { id: 'story_9_16', title: '1080 × 1920 · 9:16' }, { id: 'marketplace_2000', title: '2000 × 2000 · Marketplace' },
  ];
  const [selected, setSelected] = useState<ExportPreset[]>(['square_1080']);
  const toggle = (id: ExportPreset) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  return <Screen footer={<Button title={l(`${selected.length} Boyutu Oluştur`, `Create ${selected.length} Sizes`)} onPress={() => void onExport(selected)} loading={busy} disabled={selected.length === 0} />}>
    <ScreenHeader title={l('Çoklu Boyutlandırma', 'Multi-Size Export')} subtitle={l('Tek görselden mağaza ve sosyal medya ölçüleri üretin.', 'Create marketplace and social sizes from one image.')} onBack={onBack} />
    <Image source={{ uri: imageUri }} style={{ width: '100%', aspectRatio: 1.4, borderRadius: radius.lg, backgroundColor: palette.fill }} resizeMode="contain" />
    <View style={{ gap: space.sm, marginTop: space.lg }}>{choices.map((choice) => <Option key={choice.id} label={choice.title} selected={selected.includes(choice.id)} onPress={() => toggle(choice.id)} />)}</View>
    <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.md }}>{l('Boyutlandırma ücretsizdir ve beyaz kenar dolgusu kullanarak ürünü kesmez.', 'Sizing is free and uses white padding without cropping the product.')}</T>
  </Screen>;
}

export function BrandKitScreen({ imageUri, busy, onBack, onApply }: { imageUri: string; busy: boolean; onBack: () => void; onApply: (text: string, opacity: number, position: string) => Promise<void> }) {
  const [text, setText] = useState('Vitrivo');
  const [opacity, setOpacity] = useState(0.7);
  const [position, setPosition] = useState('southeast');
  return <Screen footer={<Button title={l('Filigranı Uygula', 'Apply Watermark')} onPress={() => void onApply(text, opacity, position)} loading={busy} disabled={!text.trim()} />}>
    <ScreenHeader title={l('Marka Kiti', 'Brand Kit')} subtitle={l('Marka adınızı sonuç görseline gerçek filigran olarak işleyin.', 'Render your brand name into the result as a real watermark.')} onBack={onBack} />
    <Image source={{ uri: imageUri }} style={{ width: '100%', aspectRatio: 1.35, borderRadius: radius.lg, backgroundColor: palette.fill }} resizeMode="contain" />
    <Card style={{ marginTop: space.lg }}>
      <Field label={l('Marka adı', 'Brand name')} value={text} onChangeText={setText} maxLength={40} />
      <T variant="caption" color={palette.inkMuted}>{l('KONUM', 'POSITION')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm, marginBottom: space.lg }}>{[
        ['northwest', l('Sol üst', 'Top left')], ['northeast', l('Sağ üst', 'Top right')], ['center', l('Orta', 'Center')], ['southwest', l('Sol alt', 'Bottom left')], ['southeast', l('Sağ alt', 'Bottom right')]
      ].map(([id, label]) => <Pressable key={id} onPress={() => setPosition(id)} style={{ paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.pill, backgroundColor: position === id ? palette.accent : palette.fill }}><T variant="footnote" color={position === id ? palette.onAccent : palette.ink}>{label}</T></Pressable>)}</View>
      <T variant="caption" color={palette.inkMuted}>{l('OPAKLIK', 'OPACITY')}</T>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>{[0.4, 0.7, 1].map((value) => <Pressable key={value} onPress={() => setOpacity(value)} style={{ flex: 1, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: opacity === value ? palette.accentSoft : palette.fill }}><T variant="footnote" center>{Math.round(value * 100)}%</T></Pressable>)}</View>
    </Card>
  </Screen>;
}

export function CopyGeneratorScreen({ token, onBack }: { token: string; onBack: () => void }) {
  const [name, setName] = useState(''); const [features, setFeatures] = useState(''); const [copy, setCopy] = useState(''); const [busy, setBusy] = useState(false);
  async function generate() { setBusy(true); try { const response = await requestJSON<{ text: string }>('/api/copy/generate', { method: 'POST', body: JSON.stringify({ product_name: name.trim(), features: features.split(',').map((x) => x.trim()).filter(Boolean), language: appLanguage }) }, token); setCopy(response.text); } catch (error) { Alert.alert(l('Metin üretilemedi', 'Could not generate copy'), error instanceof Error ? error.message : String(error)); } finally { setBusy(false); } }
  return <Screen><ScreenHeader title={l('İlan Metni', 'Listing Copy')} subtitle={l('Ürün başlığı ve satış açıklaması oluşturun.', 'Create a product title and sales description.')} onBack={onBack} />
    <Field label={l('Ürün adı', 'Product name')} value={name} onChangeText={setName} placeholder={l('Örn. El Yapımı Keten Çanta', 'e.g. Handmade Linen Bag')} />
    <Field label={l('Özellikler', 'Features')} value={features} onChangeText={setFeatures} placeholder={l('keten, fermuarlı, el yapımı', 'linen, zippered, handmade')} multiline />
    <Button title={l('Metin Üret', 'Generate Copy')} onPress={() => void generate()} loading={busy} disabled={name.trim().length < 2} />
    {copy ? <Card style={{ marginTop: space.lg }}><T variant="body">{copy}</T></Card> : null}
  </Screen>;
}

export function BatchCatalogScreen({ token, credits, scenes, onBack, onQueued, onBuyCredits }: { token: string; credits: number; scenes: Scene[]; onBack: () => void; onQueued: (jobIds: string[], balance: number) => void; onBuyCredits: () => void }) {
  const [items, setItems] = useState<PickedImage[]>([]); const [sceneId, setSceneId] = useState<Scene['id']>('white_studio'); const [busy, setBusy] = useState(false);
  async function choose() { const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 6, orderedSelection: true, quality: 0.9 }); if (!result.canceled) setItems(result.assets.slice(0, 6).map((asset) => ({ uri: asset.uri, fileName: asset.fileName ?? `urun-${Date.now()}.jpg`, mimeType: asset.mimeType ?? 'image/jpeg', width: asset.width, height: asset.height }))); }
  async function start() {
    if (credits < items.length) return onBuyCredits();
    setBusy(true);
    try {
      const keys: string[] = [];
      for (const item of items) { const form = new FormData(); form.append('image', { uri: item.uri, name: item.fileName, type: item.mimeType } as unknown as Blob); const upload = await requestJSON<{ object_key: string; quality: QualityReport }>('/api/images/upload', { method: 'POST', body: form }, token); keys.push(upload.object_key); }
      const response = await requestJSON<{ job_ids: string[]; balance: number }>('/api/images/batch-compose', { method: 'POST', body: JSON.stringify({ object_keys: keys, scene_id: sceneId }) }, token);
      onQueued(response.job_ids, response.balance);
    } catch (error) { Alert.alert(l('Toplu işlem başlatılamadı', 'Could not start batch'), error instanceof Error ? error.message : String(error)); } finally { setBusy(false); }
  }
  return <Screen footer={<Button title={items.length ? l(`${items.length} Ürünü İşle · ${items.length} Kredi`, `Process ${items.length} Items · ${items.length} Credits`) : l('Fotoğraf Seç', 'Choose Photos')} onPress={items.length ? () => void start() : () => void choose()} loading={busy} />}>
    <ScreenHeader title={l('Toplu Katalog', 'Batch Catalog')} subtitle={l('En fazla 6 ürünü aynı sahnede sıraya alın. Her ürün ayrı işlenir.', 'Queue up to 6 products in one scene. Each item is processed separately.')} onBack={onBack} />
    <Pressable onPress={() => void choose()} style={{ minHeight: 150, borderRadius: radius.lg, backgroundColor: palette.fill, alignItems: 'center', justifyContent: 'center', gap: space.sm }}><Feather name="plus" size={24} color={palette.accent} /><T variant="callout">{l('Ürün Fotoğraflarını Seç', 'Select Product Photos')}</T><T variant="footnote" color={palette.inkMuted}>{items.length}/6</T></Pressable>
    {items.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: space.lg }}>{items.map((item) => <Image key={item.uri} source={{ uri: item.uri }} style={{ width: 82, height: 82, borderRadius: radius.md }} />)}</ScrollView> : null}
    <T variant="headline" style={{ marginBottom: space.sm }}>{l('Ortak sahne', 'Shared scene')}</T>
    <View style={{ gap: space.sm }}>{scenes.map((scene) => <Option key={scene.id} label={scene.title} selected={sceneId === scene.id} onPress={() => setSceneId(scene.id)} />)}</View>
    <T variant="footnote" color={palette.inkMuted} style={{ marginTop: space.md }}>{l('Başarısız olan her işin kredisi sunucu tarafından otomatik iade edilir.', 'The server automatically refunds credit for each failed job.')}</T>
  </Screen>;
}

export function GuidedCameraScreen({ onBack, onCaptured }: { onBack: () => void; onCaptured: (image: PickedImage) => void }) {
  const [permission, requestPermission] = useCameraPermissions(); const camera = useRef<CameraView>(null); const [ready, setReady] = useState(false); const [taking, setTaking] = useState(false);
  if (!permission) return <Screen scroll={false}><ScreenHeader title={l('Çekim Rehberi', 'Camera Guide')} onBack={onBack} /></Screen>;
  if (!permission.granted) return <Screen scroll={false} footer={<Button title={l('Kameraya İzin Ver', 'Allow Camera')} onPress={() => void requestPermission()} />}><ScreenHeader title={l('Çekim Rehberi', 'Camera Guide')} subtitle={l('Ürünü kadraj çizgileriyle doğru açıdan çekmek için kamera izni gerekir.', 'Camera access is needed to frame the product with capture guides.')} onBack={onBack} /></Screen>;
  async function capture() { if (!ready || taking) return; setTaking(true); try { const photo = await camera.current?.takePictureAsync({ quality: 0.9, skipProcessing: false }); if (photo) onCaptured({ uri: photo.uri, fileName: `vitrivo-${Date.now()}.jpg`, mimeType: 'image/jpeg', width: photo.width, height: photo.height }); } finally { setTaking(false); } }
  return <View style={{ flex: 1, backgroundColor: '#000' }}><CameraView ref={camera} style={{ flex: 1 }} facing="back" onCameraReady={() => setReady(true)}>
    <View style={{ flex: 1, padding: space.xl }}><Pressable onPress={onBack} style={[roundButton, { marginTop: space.xxl, backgroundColor: 'rgba(255,255,255,.9)' }]}><Feather name="x" size={20} color={palette.ink} /></Pressable>
      <View pointerEvents="none" style={{ position: 'absolute', left: '12%', right: '12%', top: '24%', bottom: '24%', borderWidth: 2, borderColor: 'rgba(255,255,255,.8)', borderRadius: radius.lg }}><View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,.35)' }} /><View style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,.35)' }} /></View>
      <View style={{ position: 'absolute', left: space.xl, right: space.xl, bottom: space.xxxl, alignItems: 'center', gap: space.md }}><T variant="footnote" color="#FFF" center>{l('Ürünün tamamını çerçeve içinde tutun', 'Keep the entire product inside the frame')}</T><Pressable disabled={!ready || taking} onPress={() => void capture()} style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 5, borderColor: '#FFF', backgroundColor: taking ? palette.inkMuted : 'rgba(255,255,255,.28)' }} /></View>
    </View>
  </CameraView></View>;
}

const roundButton = { width: 38, height: 38, borderRadius: 19, backgroundColor: palette.fill, alignItems: 'center' as const, justifyContent: 'center' as const };
