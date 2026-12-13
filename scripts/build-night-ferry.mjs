// 用法：node scripts/build-night-ferry.mjs 输出文件名.html
import fs from "node:fs";
const root = new URL("../",import.meta.url);
const read = name => fs.readFileSync(new URL(name,root),"utf8");
const html = read("index.html")
  .replace('<html lang="zh-CN">','<html lang="zh-CN" data-night-ferry>')
  .replace(/<title>.*?<\/title>/,"<title>沪上夜航 · 沪上词境</title>")
  .replace(/<link rel="stylesheet" href="([^"?]+)[^"]*">/g,(_,name)=>"<style>"+read(name)+"</style>")
  .replace(/<script src="([^"?]+)[^"]*"><\/script>/g,(_,name)=>"<script>"+read(name).replaceAll("</script","<\\/script")+"</script>");
fs.writeFileSync(process.argv[2]||"night-ferry.html",html);
