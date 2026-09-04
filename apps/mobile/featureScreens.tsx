import { Feather } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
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
  return <Screen footer={<Button title={l('Ayarları Uygula ve Kaydet', 'Apply & Save Adjustments')} icon="check" onPress={() => void onApply(values)} loading={busy} />}>
    <ScreenHeader title={l('İleri Düzey Sahne Editörü', 'Advanced Scene Editor')} subtitle={l('Bir ürünü stüdyo ışığı altında son kez inceliyormuş gibi düzenleyin.', 'Finish the image as if reviewing it under studio lights.')} onBack={onBack} right={<View style={{ borderRadius: radius.pill, backgroundColor: palette.fill, paddingHorizontal: space.md, paddingVertical: 7 }}><T variant="caption">AI LIVE</T></View>} />
    <View style={{ width: '100%', aspectRatio: .92, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.fill }}><Image source={{ uri: imageUri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /><View style={{ position: 'absolute', left: space.sm, top: space.sm, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,.9)', paddingHorizontal: 10, paddingVertical: 6 }}><T variant="caption" color={palette.accent}>{l('CANLI ÖNİZLEME', 'LIVE PREVIEW')}</T></View><View style={{ position: 'absolute', right: space.sm, bottom: space.sm, borderRadius: radius.pill, backgroundColor: 'rgba(23,0,64,.82)', paddingHorizontal: 10, paddingVertical: 6 }}><T variant="caption" color="#FFF">4K</T></View></View>
    <View style={{ flexDirection: 'row', backgroundColor: palette.fill, borderRadius: radius.pill, padding: 4, marginTop: space.md }}>{[l('Işık & Renk', 'Light & Color'), l('Kompozisyon', 'Composition'), l('Detay', 'Detail')].map((item, index) => <View key={item} style={{ flex: 1, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: index === 0 ? palette.accent : 'transparent' }}><T variant="caption" color={index === 0 ? '#FFF' : palette.inkMuted}>{item}</T></View>)}</View>
    <Card style={{ marginTop: space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.xs }}><T variant="headline">{l('İnce Ayar', 'Fine Adjustments')}</T><Pressable onPress={() => setValues({ brightness: 1, saturation: 1, warmth: 0, sharpness: 0 })}><T variant="caption" color={palette.accent}>{l('SIFIRLA', 'RESET')}</T></Pressable></View>
      {controls.map((control) => <View key={control.key} style={{ paddingVertical: space.sm }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T variant="callout">{control.label}</T><View style={{ minWidth: 46, borderRadius: radius.pill, backgroundColor: palette.fill, paddingHorizontal: 8, paddingVertical: 4 }}><T variant="caption" center>{values[control.key].toFixed(1)}</T></View></View><Slider minimumValue={control.min} maximumValue={control.max} step={control.step} value={values[control.key]} onValueChange={(value) => setValues((current) => ({ ...current, [control.key]: value }))} minimumTrackTintColor={palette.accent} maximumTrackTintColor={palette.hairline} thumbTintColor={palette.accent} style={{ height: 34, marginHorizontal: -4 }} /></View>)}
    </Card>
    <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>{[{ label: l('Doğal', 'Natural'), value: { brightness: 1, saturation: 1, warmth: 0, sharpness: .2 } }, { label: l('Sıcak', 'Warm'), value: { brightness: 1.05, saturation: 1.1, warmth: .35, sharpness: .2 } }, { label: l('Katalog', 'Catalog'), value: { brightness: 1.15, saturation: .95, warmth: 0, sharpness: .5 } }].map((preset) => <Pressable key={preset.label} onPress={() => setValues(preset.value)} style={{ flex: 1, minHeight: 44, borderRadius: radius.pill, backgroundColor: palette.fill, alignItems: 'center', justifyContent: 'center' }}><T variant="caption">{preset.label}</T></Pressable>)}</View>
  </Screen>;
}

export function ExportSizesScreen({ imageUri, busy, onBack, onExport }: { imageUri: string; busy: boolean; onBack: () => void; onExport: (presets: ExportPreset[]) => Promise<void> }) {
  const choices: { id: ExportPreset; title: string }[] = [
    { id: 'square_1080', title: '1080 × 1080 · 1:1' }, { id: 'portrait_4_5', title: '1080 × 1350 · 4:5' },
    { id: 'story_9_16', title: '1080 × 1920 · 9:16' }, { id: 'marketplace_2000', title: '2000 × 2000 · Marketplace' },
  ];
  const [selected, setSelected] = useState<ExportPreset[]>(['square_1080']);
  const toggle = (id: ExportPreset) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  return <Screen footer={<Button title={l(`${selected.length} Formatı Hazırla`, `Prepare ${selected.length} Formats`)} icon="download" onPress={() => void onExport(selected)} loading={busy} disabled={selected.length === 0} />}>
    <ScreenHeader title={l('E‑Ticaret Dışa Aktar', 'Commerce Export')} subtitle={l('Tek ana görselden tüm mağaza ve sosyal medya teslimlerini oluşturun.', 'Create every storefront and social delivery from one master image.')} onBack={onBack} right={<View style={{ backgroundColor: palette.fill, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 }}><T variant="caption">4K MASTER</T></View>} />
    <View style={{ width: '100%', aspectRatio: 1.45, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.fill }}><Image source={{ uri: imageUri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /><View style={{ position: 'absolute', left: 10, bottom: 10, backgroundColor: 'rgba(23,0,64,.8)', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}><T variant="caption" color="#FFF">{l('ANA GÖRSEL', 'MASTER IMAGE')}</T></View></View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: space.lg, marginBottom: space.sm }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#5654A8' }} /><T variant="caption" color={palette.inkMuted}>{l('TESLİM FORMATLARI', 'DELIVERY FORMATS')}</T></View>
    <View style={{ gap: space.sm }}>{choices.map((choice) => { const on = selected.includes(choice.id); return <Pressable key={choice.id} onPress={() => toggle(choice.id)} style={{ minHeight: 64, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: on ? palette.accentSoft : palette.surface, borderWidth: 1, borderColor: on ? palette.accent : palette.hairline, flexDirection: 'row', alignItems: 'center', gap: space.md }}><View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: on ? palette.accent : palette.fill, alignItems: 'center', justifyContent: 'center' }}><Feather name={choice.id.includes('story') ? 'smartphone' : choice.id.includes('portrait') ? 'instagram' : 'shopping-bag'} size={18} color={on ? '#FFF' : palette.accent} /></View><View style={{ flex: 1 }}><T variant="callout">{choice.title}</T><T variant="footnote" color={palette.inkMuted}>{l('Ürünü kesmeden akıllı boşluk ekler', 'Adds smart padding without cropping')}</T></View><Feather name={on ? 'check-circle' : 'circle'} size={20} color={on ? palette.accent : palette.inkFaint} /></Pressable>; })}</View>
    <Card style={{ marginTop: space.md, flexDirection: 'row', gap: space.md, backgroundColor: palette.fill }}><Feather name="shield" size={18} color={palette.accent} /><T variant="footnote" color={palette.inkMuted} style={{ flex: 1 }}>{l('Boyutlandırma ücretsizdir; beyaz kenar dolgusu kullanır ve ürünün hiçbir bölümünü kesmez.', 'Sizing is free, uses white padding, and never crops the product.')}</T></Card>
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
      <View style={{ width: 176, aspectRatio: 1, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', marginTop: space.sm, marginBottom: space.lg }}>{['northwest','','northeast','','center','','southwest','','southeast'].map((id, index) => <Pressable key={`${id}-${index}`} disabled={!id} onPress={() => id && setPosition(id)} style={{ width: '33.333%', height: '33.333%', alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: id && position === id ? palette.accent : palette.fill, alignItems: 'center', justifyContent: 'center' }}>{id ? <Feather name="plus" size={15} color={position === id ? '#FFF' : palette.inkFaint} /> : null}</View></Pressable>)}</View>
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
      <View style={{ flex: 1, padding: 20 }}><View style={{ marginTop: space.xxl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Pressable onPress={onBack} style={[roundButton, { backgroundColor: 'rgba(255,255,255,.92)' }]}><Feather name="x" size={20} color={palette.ink} /></Pressable><View style={{ height: 36, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,.9)', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#4F46E5' }} /><T variant="caption" color={palette.accent}>{l('AI ATÖLYE VİZÖR', 'AI ATELIER VIEWFINDER')}</T></View><View style={[roundButton, { backgroundColor: 'rgba(255,255,255,.92)' }]}><Feather name="sliders" size={18} color={palette.ink} /></View></View>
      <View style={{ position: 'absolute', left: 20, right: 20, top: 112, flexDirection: 'row', gap: 6 }}>{[l('3D Kadraj Kuralı', '3D Framing'), l('Simetri Kılavuzu', 'Symmetry'), l('Gölge', 'Shadow')].map((item, index) => <View key={item} style={{ flex: 1, minHeight: 36, borderRadius: radius.pill, backgroundColor: index === 0 ? 'rgba(46,16,101,.9)' : 'rgba(255,255,255,.9)', alignItems: 'center', justifyContent: 'center' }}><T variant="caption" color={index === 0 ? '#FFF' : palette.ink}>{item}</T></View>)}</View>
      <View pointerEvents="none" style={{ position: 'absolute', left: '12%', right: '12%', top: '24%', bottom: '28%', borderWidth: 2, borderColor: 'rgba(255,255,255,.8)', borderRadius: radius.lg }}><View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,.4)' }} /><View style={{ position: 'absolute', top: '33%', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,.4)' }} /><View style={{ position: 'absolute', top: '66%', left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,.4)' }} /></View>
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 34, backgroundColor: 'rgba(250,249,246,.94)', borderRadius: radius.xl, padding: space.md, alignItems: 'center', gap: space.sm }}><View style={{ borderRadius: radius.pill, backgroundColor: palette.surface, paddingHorizontal: 14, paddingVertical: 7 }}><T variant="callout">{l('Ürünün tamamını kadrajda tutun', 'Keep the entire product in frame')}</T></View><T variant="caption" color={palette.inkMuted}>{l('DOĞAL DÜZEY · MESAFE 35–45 CM', 'LEVEL · DISTANCE 35–45 CM')}</T><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}><View style={{ width: 52, alignItems: 'center' }}><Feather name="image" size={20} color={palette.inkMuted} /><T variant="caption" color={palette.inkMuted}>{l('Galeri', 'Gallery')}</T></View><Pressable disabled={!ready || taking} onPress={() => void capture()} style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 5, borderColor: palette.surface, backgroundColor: taking ? palette.inkMuted : palette.accent, alignItems: 'center', justifyContent: 'center', shadowColor: palette.accent, shadowOpacity: .3, shadowRadius: 12 }}><Feather name="camera" size={26} color="#FFF" /></Pressable><View style={{ width: 52, alignItems: 'center' }}><Feather name="rotate-cw" size={20} color={palette.inkMuted} /><T variant="caption" color={palette.inkMuted}>{l('Çevir', 'Rotate')}</T></View></View></View>
    </View>
  </CameraView></View>;
}

const roundButton = { width: 38, height: 38, borderRadius: 19, backgroundColor: palette.fill, alignItems: 'center' as const, justifyContent: 'center' as const };
