import {readFileSync} from "node:fs";
import {lenses,validateBundle} from "./validation-core.mjs";
const keys=["role","evidence","mapping","output","learning"];
export const schemas=Object.fromEntries(keys.map(k=>[k,JSON.parse(readFileSync(new URL("../schemas/"+k+".schema.json",import.meta.url),"utf8"))]));
// CLI: role file.json, or bundle file.json (object containing any record types).
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
 try{const [type,path]=process.argv.slice(2);if(!path||(!keys.includes(type)&&type!=="bundle"))throw Error("Usage: node scripts/validate.mjs <role|evidence|mapping|output|learning|bundle> <json>");const data=JSON.parse(readFileSync(path,"utf8"));const bundle=type==="bundle"?data:{[type]:data};const errors=validateBundle(bundle,schemas,lenses);if(errors.length){console.error(errors.join("\n"));process.exitCode=1;}else console.log("PASS (shape and available cross-record checks only; not claim entailment)");}catch(e){console.error(e.message);process.exitCode=1;}
}
