export const APP_NAME = '아미 랜덤채팅'

// 라운지 목록. 공식 사진·로고 없이 텍스트와 색만 사용합니다.
export const LOUNGES = [
  { id: 'ANY',   name: '전체',   hue: 272 },
  { id: 'RM',    name: 'RM',    hue: 258 },
  { id: 'JIN',   name: '진',    hue: 335 },
  { id: 'SUGA',  name: '슈가',  hue: 205 },
  { id: 'JHOPE', name: '제이홉', hue: 30 },
  { id: 'JIMIN', name: '지민',  hue: 290 },
  { id: 'V',     name: '뷔',    hue: 160 },
  { id: 'JK',    name: '정국',  hue: 350 },
]
export const loungeById = (id) => LOUNGES.find((l) => l.id === id)

// 공감 빠른 선택 (그 밖의 이모티콘은 핸드폰 키보드로 직접 입력)
export const QUICK_EMOJIS = [
  '💜', '😂', '🥹', '😭', '😍', '🥰', '👍', '👏',
  '🙌', '🔥', '✨', '🎉', '😮', '🤣', '😊', '🥺',
  '💯', '🙏', '😆', '🤭', '😳', '💗', '🫶', '🤍',
]

// 입력에서 첫 이모티콘 하나만 꺼내기 (글자·숫자면 null)
export function firstEmoji(text) {
  const t = (text || '').trim()
  if (!t) return null
  let g = t
  try { g = [...new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(t)][0].segment } catch { g = [...t][0] }
  if (!/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g)) return null
  if (/[\p{L}\p{N}\s]/u.test(g.replace(/\uFE0F|\u200D|\u20E3/g, '')) && !/\p{Extended_Pictographic}/u.test(g)) return null
  return g.length <= 12 ? g : null
}

export const REPORT_REASONS = [
  '욕설·비하·혐오 표현',
  '성적인 대화 또는 요구',
  '연락처·만남·금전 요구',
  '도배·광고',
  '기타',
]

export function friendlyError(e) {
  const m = String(e?.message || e)
  if (m.includes('too_fast')) return '조금 천천히 보내 주세요'
  if (m.includes('banned')) return '이용이 정지된 계정이에요'
  if (m.includes('not_authenticated')) return '먼저 규칙을 확인해 주세요'
  if (m.includes('bad_nickname')) return '닉네임은 1–12자, 연락처나 @·# 없이 정해 주세요'
  if (m.includes('age_not_allowed')) return '내 나이대 공간이 아니에요'
  if (m.includes('too_many_reactions')) return '한 글에 공감은 5개까지 남길 수 있어요'
  if (m.includes('bad_emoji')) return '이모티콘만 남길 수 있어요'
  return m
}

// 공간: 전체는 누구나, 나이대 공간은 처음 고른 나이대 하나만
export const SPACES = [
  { id: 'all',      name: '전체 공간',     sub: '나이 상관없이 모든 아미', emoji: '💜' },
  { id: 'teen',     name: '10대 공간',     sub: '14–19세',             emoji: '🎒' },
  { id: 'adult_20', name: '20대 공간',     sub: '20–29세',             emoji: '☕' },
  { id: 'adult_30', name: '30대 이상 공간', sub: '30세 이상',            emoji: '🌙' },
]
export const spaceById = (id) => SPACES.find((s) => s.id === id)
export const AGE_LABEL = { teen: '10대', adult_20: '20대', adult_30: '30대 이상' }
const isAdult = (a) => a === 'adult_20' || a === 'adult_30'
// 10대 공간은 10대만, 20대·30대 이상 공간은 성인 누구나
export function canEnter(space, age) {
  if (space === 'all') return true
  if (space === 'teen') return age === 'teen'
  return isAdult(age)
}

export function randomNick() {
  return '아미' + String(Math.floor(Math.random() * 90) + 10) // 아미10 ~ 아미99
}
