import { createSupabaseApi } from './supabaseApi.js'
import { createDemoApi } from './demoApi.js'

// 1) 빌드할 때 넣은 .env 값, 2) 없으면 사이트 폴더의 config.js 값
const cfg = (typeof window !== 'undefined' && window.ARMY_CONFIG) || {}
const url = import.meta.env.VITE_SUPABASE_URL || cfg.SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || cfg.SUPABASE_KEY
const forceDemo = typeof location !== 'undefined' && /[?&]demo\b/.test(location.search)

// 주소·키가 없으면 자동으로 체험 모드
export const api = url && key && !forceDemo ? createSupabaseApi(url, key) : createDemoApi()
