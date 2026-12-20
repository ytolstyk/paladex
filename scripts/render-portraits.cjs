// Runs under Electron (not Node): crops and resizes source paintings into JPEGs with `nativeImage`.
//   electron scripts/render-portraits.cjs <jobs.json>
// jobs.json: [{ input, output, width, quality, crop?: { x, y, width, height } }]
const { app, nativeImage } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
const { resolve } = require('node:path')

app.disableHardwareAcceleration()
app
  .whenReady()
  .then(() => {
    const jobs = JSON.parse(readFileSync(resolve(process.argv.at(-1)), 'utf8'))
    let source = { path: '', image: null }
    for (const job of jobs) {
      // Jobs for one painting are next to each other: decode it once.
      if (source.path !== job.input) source = { path: job.input, image: nativeImage.createFromPath(job.input) }
      if (source.image.isEmpty()) throw new Error(`Cannot read ${job.input}`)
      const cut = job.crop ? source.image.crop(job.crop) : source.image
      writeFileSync(job.output, cut.resize({ width: job.width, quality: 'best' }).toJPEG(job.quality))
    }
    app.quit()
  })
  .catch((err) => {
    console.error(err)
    app.exit(1) // never hang the caller
  })
