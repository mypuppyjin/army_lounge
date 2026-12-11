import { createClient } from '@supabase/supabase-js'

const toMsg = (m) => ({
  id: m.id, nick: m.sender_nick, tag: m.sender_tag, body: m.body, mine: m.mine,
  reply: m.reply_to ? { id: m.reply_to, who: m.reply_nick, body: m.reply_body } : null,
})

export function createSupabaseApi(url, key) {
  const sb = createClient(url, key, { auth: { persistSession: true } })
  const must = ({ data, error }) => {
    if (error) throw new Error(error.message)
    return data
  }

  return {
    mode: 'live',

    // 로그인 화면 없이, 브라우저마다 익명 아이디를 자동으로 만듦 (Supabase 익명 로그인, 무료)
    async start() {
      const { data } = await sb.auth.getSession()
      if (!data.session) must(await sb.auth.signInAnonymously())
    },
    async getUser() {
      const { data } = await sb.auth.getSession()
      return data.session?.user ? { id: data.session.user.id } : null
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb())
      return () => data.subscription.unsubscribe()
    },
    async me() { return must(await sb.rpc('me')) },
    async setNickname(n) { return must(await sb.rpc('set_nickname', { p_nick: n })) },
    async setAge(a) { return must(await sb.rpc('set_age', { p_age: a })) },

    async listLounge(space, lounge, after = 0) {
      return must(await sb.rpc('list_lounge', { p_space: space, p_lounge: lounge, p_after: after })).map(toMsg)
    },
    async sendLounge(space, lounge, body, replyTo = null) {
      const [m] = must(await sb.rpc('send_lounge', { p_space: space, p_lounge: lounge, p_body: body, p_reply: replyTo }))
      return toMsg(m)
    },
    // { [글 id]: [{ emoji, cnt, mine }] }
    async loungeCounts(space, lounge) {
      const rows = must(await sb.rpc('lounge_counts', { p_space: space, p_lounge: lounge }))
      const out = {}
      for (const r of rows) (out[r.id] ??= []).push({ emoji: r.emoji, cnt: r.cnt, mine: r.mine })
      return out
    },
    async react(id, emoji) { return must(await sb.rpc('toggle_react', { p_message: id, p_emoji: emoji })) },
    async reportLounge(id, reason) { must(await sb.rpc('report_lounge', { p_message: id, p_reason: reason })) },

    // ---- 관리자 ----
    async adminReports() {
      return must(await sb.from('lounge_reports').select('*').order('created_at', { ascending: false }).limit(200))
    },
    async adminRoomMessages(r) {
      return must(await sb.from('lounge_messages').select('*').eq('space', r.space).eq('lounge', r.lounge)
        .gte('id', r.message_id - 20).lte('id', r.message_id + 5).order('id'))
    },
    async adminBan(userId, days) { must(await sb.rpc('admin_ban', { p_user: userId, p_days: days })) },
    async adminResolve(r, hide) { must(await sb.rpc('admin_resolve_lounge', { p_report: r.id, p_hide: !!hide })) },
  }
}
