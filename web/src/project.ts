import { MAX_COUNTRIES } from './geo/continent'
import { uid } from './tracks'
import { DEFAULT_STEP_SECONDS } from './duration'
import { COUNTRY_PALETTE, type Country, type Granularity, type Project } from './types'

const STORE_KEY = 'skm.projects.v1'

export interface NewProjectInput {
  title: string
  granularity: Granularity
  startYear: number
  startMonth: number
  startDay: number
  stepCount: number
  countryCount: number
}

export function makeProject(input: NewProjectInput): Project {
  const countries: Country[] = []
  for (let i = 0; i < MAX_COUNTRIES; i++) {
    countries.push({
      id: 'c' + i,
      slot: i,
      keys: [
        {
          t: 0,
          active: i < input.countryCount,
          name: '国' + (i + 1),
          color: COUNTRY_PALETTE[i],
          power: 50,
          icon: null,
          seed: null,
        },
      ],
    })
  }
  return {
    id: uid('prj'),
    version: 1,
    title: input.title || '無題',
    granularity: input.granularity,
    startYear: input.startYear,
    startMonth: input.startMonth,
    startDay: input.startDay,
    stepCount: input.stepCount,
    stepSeconds: DEFAULT_STEP_SECONDS,
    durationKeys: [{ t: 0, seconds: DEFAULT_STEP_SECONDS }],
    eras: [{ id: uid('era'), start: 0, end: input.stepCount, name: '' }],
    captions: [],
    countries,
    warlords: [],
    events: [],
    relations: [],
    updatedAt: Date.now(),
  }
}

interface StoreShape {
  [id: string]: Project
}

function readStore(): StoreShape {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeStore(store: StoreShape) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store))
  } catch (err) {
    console.warn('保存に失敗しました', err)
  }
}

export function listProjects(): Project[] {
  return Object.values(readStore()).sort((a, b) => b.updatedAt - a.updatedAt)
}

export function loadProject(id: string): Project | null {
  return readStore()[id] ?? null
}

export function saveProject(project: Project) {
  const store = readStore()
  store[project.id] = { ...project, updatedAt: Date.now() }
  writeStore(store)
}

export function deleteProject(id: string) {
  const store = readStore()
  delete store[id]
  writeStore(store)
}

/** 共有リンクから編集に入るときは、必ず自分の手元へコピーしてから編集させる。 */
export function duplicateProject(project: Project, title?: string): Project {
  return {
    ...structuredClone(project),
    id: uid('prj'),
    title: title ?? project.title + 'のコピー',
    updatedAt: Date.now(),
  }
}

export function isProject(value: unknown): value is Project {
  const p = value as Project
  return (
    !!p &&
    typeof p === 'object' &&
    typeof p.stepCount === 'number' &&
    Array.isArray(p.countries) &&
    Array.isArray(p.eras)
  )
}
