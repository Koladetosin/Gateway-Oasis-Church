import fs from 'node:fs';
import assert from 'node:assert/strict';
const {default:worker}=await import('data:text/javascript;base64,'+fs.readFileSync('dist/server/index.js').toString('base64'));
const get=path=>worker.fetch(new Request('https://example.test'+path),{});
const home=await get('/');const h=await home.text();assert.match(h,/href="\/gallery\/">Gallery/);assert.match(h,/How Full Is Your Cup of Salvation\?/);assert.match(h,/Acts 7:1–60/);
const gallery=await get('/gallery/');assert.equal(gallery.status,200);const listing=await gallery.text();assert.match(listing,/href="\/gallery\/ChristmasCarol2026\/"/);assert.match(listing,/0 photos/);assert.doesNotMatch(listing,/pics\d+\.webp/);
const album=await get('/gallery/ChristmasCarol2026/');assert.equal(album.status,200);const markup=await album.text();assert.match(markup,/Christmas Carol 2026/);assert.match(markup,/No photos in this album/);assert.doesNotMatch(markup,/data-photo=|pics\d+\.webp|<script>/);
for(let i=1;i<=9;i++){const p='/gallery/ChristmasCarol2026/pics'+i+'.webp';assert.equal((await get(p)).status,404,p);assert.ok(!fs.existsSync('web'+p));}
console.log('Album and Gallery preserved; all nine old image routes return 404; sermon and reading preserved.');
