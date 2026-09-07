import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { SceneGenerationService, visualizationOutputSize } from "../src/services/scene-generation-service.js";
import { visualizationSubtypes, type VisualizationMode } from "../src/domain.js";

describe("visualization canvas and placement contracts", () => {
  it.each([[1200,1800],[1800,1200],[1024,1024],[3000,1000],[1000,3000],[410,461]])("preserves %ix%i aspect within API limits without forcing a square",(width,height)=>{
    const [w,h]=visualizationOutputSize(width,height).split("x").map(Number) as [number,number];
    expect(w%16).toBe(0);expect(h%16).toBe(0);
    expect(w*h).toBeGreaterThanOrEqual(655360);expect(w*h).toBeLessThanOrEqual(1024*1024);
    expect(Math.max(w/h,h/w)).toBeLessThanOrEqual(3);
    expect(Math.abs(w/h-width/height)).toBeLessThan(.035);
  });
  it("rejects unsupported panoramas instead of stretching them",()=>{
    expect(()=>visualizationOutputSize(4000,500)).toThrow();
  });
  for(const [mode,subtypes] of Object.entries(visualizationSubtypes)) {
    it.each(subtypes)(`${mode}/%s sends distinct references, medium quality and canvas-preserving instructions`,async(subtype)=>{
      const context=await sharp({create:{width:800,height:1200,channels:3,background:"#55aacc"}}).png().toBuffer();
      const item=await sharp({create:{width:700,height:700,channels:3,background:"#cc4422"}}).png().toBuffer();
      let sent:FormData|undefined;
      const service=new SceneGenerationService(readConfig({NODE_ENV:"test",OPENAI_API_KEY:"test"}),(async(_u,init)=>{
        sent=init?.body as FormData;
        return new Response(JSON.stringify({data:[{b64_json:context.toString('base64')}]}),{status:200});
      }) as typeof fetch);
      await service.visualize(item,context,mode as VisualizationMode,subtype);
      expect(sent?.get('size')).toBe(visualizationOutputSize(800,1200));
      expect(sent?.get('quality')).toBe('medium');
      const images=sent!.getAll('image[]') as Blob[];
      expect((await sharp(Buffer.from(await images[0]!.arrayBuffer())).metadata()).height).toBe(1200);
      expect((await sharp(Buffer.from(await images[1]!.arrayBuffer())).metadata()).height).toBe(700);
      const prompt=String(sent?.get('prompt'));
      expect(prompt).toContain('CANVAS LOCK');expect(prompt).not.toContain('undefined');
      if(subtype==='wall_art')expect(prompt).toContain('FLUSH');
      if(subtype==='rug')expect(prompt).toContain('FLAT');
      if(subtype==='earring')expect(prompt).toContain('matching pair');
      if(subtype==='lighting')expect(prompt).toContain('fixture type');
    });
  }
});
