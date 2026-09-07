import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readConfig } from "../src/config.js";
import { ProductIdentityService } from "../src/services/product-identity-service.js";

const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("openai", () => ({ default: class { responses = { create: mocks.create }; } }));
afterEach(() => vi.clearAllMocks());
const scores = {score_scale:"0_to_100",overall_score:100,shape_score:100,color_score:100,material_score:100,branding_score:100,severe_mismatch:false,reasons:["identical product"]};
const source = () => sharp({create:{width:1200,height:1600,channels:3,background:"#cc5533"}}).png().toBuffer();
const service = () => new ProductIdentityService(readConfig({NODE_ENV:"test",OPENAI_API_KEY:"test"}));

describe("real-provider identity evaluation contract", () => {
  it("uses explicit integer percentage scores and anchors an identical image at 100", async () => {
    mocks.create.mockImplementation(async (request) => {
      const prompt = request.input[0].content[0].text;
      expect(prompt).toContain("100, NEVER 1");
      expect(request.text.format.schema.properties.score_scale.enum).toEqual(["0_to_100"]);
      expect(request.text.format.schema.properties.overall_score.type).toBe("integer");
      return {output_text:JSON.stringify(scores)};
    });
    const image = await source();
    const result = await service().compare([image],image,false);
    expect(result).toMatchObject({passed:true,overallScore:100,evaluationAvailable:true});
  });

  it("treats malformed 0-1 output as an evaluator failure, not evidence to regenerate", async () => {
    mocks.create.mockResolvedValue({output_text:JSON.stringify({...scores,overall_score:0.95})});
    const image = await source();
    expect(await service().compare([image],image,false)).toMatchObject({passed:false,evaluationAvailable:false});
  });

  it("does not multiply a genuinely very low score into a passing score", async () => {
    mocks.create.mockResolvedValue({output_text:JSON.stringify({...scores,overall_score:1,severe_mismatch:true})});
    const image = await source();
    expect(await service().compare([image],image,false)).toMatchObject({passed:false,overallScore:1,evaluationAvailable:true});
  });

  it("supplies person context separately and allows wearing-induced folds in clothing", async () => {
    mocks.create.mockResolvedValue({output_text:JSON.stringify({...scores,context_score:100,placement_score:100})});
    const image = await source();
    await service().compare([image],image,false,{mode:"clothing",subtype:"top",contextImage:image});
    const content = mocks.create.mock.calls[0]![0].input[0].content;
    expect(content.filter((part:{type:string})=>part.type==="input_image")).toHaveLength(3);
    expect(content[0].text).toContain("NOT another product");
    expect(content[0].text).toContain("NOT redesigned geometry");
    const canvasRequest=mocks.create.mock.calls[1]![0];
    expect(canvasRequest.text.format.name).toBe("vitrivo_canvas_comparison");
    expect(canvasRequest.input[0].content.filter((part:{type:string})=>part.type==="input_image")).toHaveLength(2);
    expect(canvasRequest.input[0].content[0].text).toContain("different setting is NEVER acceptable");
  });

  it.each([{context_score:40,placement_score:100},{context_score:100,placement_score:40}])("rejects perfect product scores when context or placement fails: %j", async (extra) => {
    mocks.create.mockResolvedValue({output_text:JSON.stringify({...scores,...extra})});
    const image=await source();
    const result=await service().compare([image],image,true,{mode:"home",subtype:"wall_art",contextImage:image});
    expect(result).toMatchObject({passed:false,evaluationAvailable:true,overallScore:100});
    expect(result.reasons.length).toBeGreaterThan(1);
  });

  it("fails closed when visualization context scores are missing",async()=>{
    mocks.create.mockResolvedValue({output_text:JSON.stringify(scores)});
    const image=await source();
    expect(await service().compare([image],image,true,{mode:"jewelry",subtype:"ring",contextImage:image})).toMatchObject({passed:false,evaluationAvailable:false});
  });
});
