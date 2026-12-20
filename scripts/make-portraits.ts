/**
 * `npm run portraits [source-folder]`: the character paintings (default `~/Pictures/DnD`) -> `src/renderer/assets/portraits/`.
 * The generated files are what the app builds from, so a normal build never needs this or the source folder. Run it after adding
 * a painting (list it in `domain/portraits.ts`, then give it a crop here) or after changing a crop, and look at every `-face.jpg`.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import electron from 'electron'
import { DEFAULT_PAINTING, HELM_PAINTING, PAINTINGS, paintingFileNames, type PaintingId } from '../src/renderer/domain/portraits'

const SOURCE_DIR = resolve(process.argv[2] ?? join(homedir(), 'Pictures', 'DnD'))
const OUT_DIR = resolve('src/renderer/assets/portraits')

/** Source file name, and the square around the head: center and side, in source pixels. */
const SOURCES: Record<PaintingId, { file: string; face: { x: number; y: number; size: number } }> = {
  wings11: { file: 'havel_wings11.png', face: { x: 1436, y: 400, size: 220 } },
  wings9: { file: 'havel_wings9.png', face: { x: 1439, y: 385, size: 290 } },
  wings1: { file: 'havel_wings.png', face: { x: 1570, y: 490, size: 290 } },
  wings2: { file: 'havel_wings2.png', face: { x: 1440, y: 490, size: 290 } },
  wings3: { file: 'havel_wings3.png', face: { x: 1450, y: 505, size: 290 } },
  wings4: { file: 'havel_wings4.png', face: { x: 1480, y: 395, size: 260 } },
  wings5: { file: 'havel_wings5.png', face: { x: 1575, y: 370, size: 240 } },
  wings6: { file: 'havel_wings6.png', face: { x: 1428, y: 415, size: 240 } },
  wings7: { file: 'havel_wings7.png', face: { x: 1436, y: 375, size: 240 } },
  wings8: { file: 'havel_wings8.png', face: { x: 1436, y: 315, size: 240 } },
  wings10: { file: 'havel_wings10.png', face: { x: 1481, y: 560, size: 230 } }
}

/** The two that fill the screen by default are kept sharper than the rest. */
const HERO_WIDTH = 2200
const FULL_WIDTH = 1600
const THUMB_WIDTH = 480
const FACE_WIDTH = 320
/** Far longer than the job takes: an Electron that never gets ready must not hang the script. */
const RENDER_TIMEOUT_MS = 120_000

function main(): void {
  mkdirSync(OUT_DIR, { recursive: true })
  const jobs = PAINTINGS.flatMap(({ id }) => {
    const { file, face } = SOURCES[id]
    const input = join(SOURCE_DIR, file)
    const half = Math.round(face.size / 2)
    const crop = { x: face.x - half, y: face.y - half, width: face.size, height: face.size }
    const width = id === DEFAULT_PAINTING || id === HELM_PAINTING ? HERO_WIDTH : FULL_WIDTH
    const names = paintingFileNames(id)
    return [
      { input, output: join(OUT_DIR, names.full), width, quality: 80 },
      { input, output: join(OUT_DIR, names.face), width: FACE_WIDTH, quality: 85, crop },
      { input, output: join(OUT_DIR, names.thumb), width: THUMB_WIDTH, quality: 78 }
    ]
  })

  const work = mkdtempSync(join(tmpdir(), 'paladex-portraits-'))
  try {
    const list = join(work, 'jobs.json')
    writeFileSync(list, JSON.stringify(jobs))
    // Outside Electron the `electron` package's default export is the path to its binary.
    execFileSync(electron as unknown as string, ['scripts/render-portraits.cjs', list], { stdio: 'inherit', timeout: RENDER_TIMEOUT_MS })
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
  console.log(`Wrote ${jobs.length} files to ${OUT_DIR}`)
}

main()
