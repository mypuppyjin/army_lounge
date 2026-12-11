// 체험 모드: 서버 없이 화면 흐름을 볼 수 있게 가상의 아미들이 대화합니다.
import { maskContact } from './mask.js'
import { randomNick, canEnter } from './data.js'

const LINES = [
  '오늘 무대 영상 다들 봤어요? 💜', '이 노래 진짜 명곡이에요ㅠㅠ', '저 방금 입덕했어요!! 추천곡 알려주세요',
  '콘서트 응원법 연습 중ㅋㅋ', '아미들 다 행복하세요 💜', '자컨 최신화 레전드였다', '다들 최애 생일 준비하셨나요?',
  '입덕곡이 봄날인 사람 손', '오늘 날씨 완전 콘서트 날씨', '앨범 언박싱 했는데 포카 최애 나왔어요!!',
  '새벽 감성엔 역시 이 노래', '다들 굿즈 뭐 모으세요?', '헐 저도요ㅋㅋㅋ', '완전 공감해요',
]
const tag = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0')
const pick = () => LINES[Math.floor(Math.random() * LINES.length)]
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const bot = () => ({ nick: randomNick(), tag: tag() })

export function createDemoApi() {
  let user = null // 체험 모드는 상태를 저장하지 않음
  let profile = null
  let msgId = 1
  const myTag = tag()
  const lounges = {}
  const hidden = new Set()
  const reacts = {} // id -> [{ emoji, cnt, mine }]
  const authSubs = new Set()
  const canUse = (space) => canEnter(space, profile?.age_group)

  function L(space, lounge) {
    const k = space + ':' + lounge
    if (!lounges[k]) {
      const arr = Array.from({ length: 7 }, () => ({ id: msgId++, ...bot(), body: pick(), mine: false, reply: null }))
      arr[4].reply = { id: arr[1].id, who: `${arr[1].nick}#${arr[1].tag}`, body: arr[1].body }
      reacts[arr[0].id] = [{ emoji: '💜', cnt: 3, mine: false }, { emoji: '😂', cnt: 2, mine: false }]
      reacts[arr[2].id] = [{ emoji: '🥹', cnt: 1, mine: false }]
      lounges[k] = arr
      setInterval(() => { if (Math.random() < 0.5) arr.push({ id: msgId++, ...bot(), body: pick(), mine: false, reply: null }) }, 4500)
    }
    return lounges[k]
  }

  return {
    mode: 'demo',
    async start() {
      await wait(150)
      user = { id: 'demo-user' }
      profile = profile ?? { id: 'demo-user', nickname: null, age_group: null, is_admin: true, banned_until: null }
      authSubs.forEach((f) => f())
    },
    async getUser() { return user },
    onAuthChange(cb) { authSubs.add(cb); return () => authSubs.delete(cb) },
    async me() { return user ? { ...profile } : null },
    async setNickname(n) {
      const v = n.trim()
      if (v.length < 1 || v.length > 12 || maskContact(v) !== v || /[#@]/.test(v)) throw new Error('bad_nickname')
      profile.nickname = v
      return { ...profile }
    },
    async setAge(a) { if (!profile.age_group) profile.age_group = a; return { ...profile } },

    async listLounge(space, lounge, after = 0) {
      if (!canUse(space)) return []
      return L(space, lounge).filter((m) => m.id > after && !hidden.has(m.tag)).slice(-100)
    },
    async sendLounge(space, lounge, body, replyTo = null) {
      if (!user) throw new Error('not_authenticated')
      if (!canUse(space)) throw new Error('age_not_allowed')
      const arr = L(space, lounge)
      const q = replyTo && arr.find((x) => x.id === replyTo)
      const nick = profile.nickname || '아미'
      const m = { id: msgId++, nick, tag: myTag, body: maskContact(body), mine: true,
        reply: q ? { id: q.id, who: `${q.nick}#${q.tag}`, body: q.body.slice(0, 60) } : null }
      arr.push(m)
      setTimeout(() => {
        if (Math.random() < 0.6) arr.push({ id: msgId++, ...bot(), body: pick(), mine: false, reply: { id: m.id, who: `${nick}#${myTag}`, body: m.body.slice(0, 60) } })
        const e = ['💜', '😂', '👍', '🥹', '🔥'][Math.floor(Math.random() * 5)]
        reacts[m.id] = [...(reacts[m.id] ?? []), { emoji: e, cnt: 1 + Math.floor(Math.random() * 3), mine: false }]
      }, 1500 + Math.random() * 2000)
      return m
    },
    async loungeCounts(space, lounge) {
      const ids = new Set(L(space, lounge).map((x) => x.id))
      return Object.fromEntries(Object.entries(reacts).filter(([k]) => ids.has(+k)).map(([k, v]) => [k, v.map((x) => ({ ...x }))]))
    },
    async react(id, emoji) {
      const list = reacts[id] ?? []
      const r = list.find((x) => x.emoji === emoji)
      if (r?.mine) { r.cnt -= 1; r.mine = false } else if (r) { r.cnt += 1; r.mine = true } else list.push({ emoji, cnt: 1, mine: true })
      reacts[id] = list.filter((x) => x.cnt > 0)
    },
    async reportLounge(id) {
      await wait(300)
      for (const k in lounges) { const m = lounges[k].find((x) => x.id === id); if (m) hidden.add(m.tag) }
    },

    async adminReports() {
      const ago = (h) => new Date(Date.now() - h * 36e5).toISOString()
      return [
        { id: 3, space: 'teen', lounge: 'JK', message_id: 3, reporter: 'u-1029', reported: 'u-5521', reason: '연락처·만남·금전 요구', status: 'open', created_at: ago(1) },
        { id: 2, space: 'all', lounge: 'ANY', message_id: 2, reporter: 'u-3310', reported: 'u-0788', reason: '욕설·비하·혐오 표현', status: 'open', created_at: ago(20) },
        { id: 1, space: 'adult_20', lounge: 'V', message_id: 1, reporter: 'u-4120', reported: 'u-9001', reason: '도배·광고', status: 'resolved', created_at: ago(70) },
      ]
    },
    async adminRoomMessages() {
      return [
        { id: 1, sender: 'u-1029', sender_nick: '봄날토끼', sender_tag: '1029', body: '안녕하세요 정국 최애예요!' },
        { id: 2, sender: 'u-5521', sender_nick: '새벽고래', sender_tag: '5521', body: '몇 살이에요? 사는 곳 어디예요' },
        { id: 3, sender: 'u-5521', sender_nick: '새벽고래', sender_tag: '5521', body: '[아이디 가림] 여기로 연락해요' },
      ]
    },
    async adminBan() { await wait(300) },
    async adminResolve() { await wait(200) },
  }
}
