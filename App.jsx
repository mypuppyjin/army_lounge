import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import {
  APP_NAME, LOUNGES, loungeById, SPACES, spaceById, AGE_LABEL, canEnter, REPORT_REASONS, friendlyError, randomNick, firstEmoji,
} from './data.js'
import { looksLikeContact } from './mask.js'
import Admin from './Admin.jsx'

export default function App() {
  const [me, setMe] = useState(null)
  const [ready, setReady] = useState(false)
  const [space, setSpace] = useState(null) // null = 첫 화면(공간 고르기)
  const [lounge, setLounge] = useState('ANY')
  const [agreed, setAgreed] = useState(() => {
    if (api.mode === 'demo') return false
    try { return localStorage.getItem('army-lounge:agreed') === '1' } catch { return false }
  })
  const [admin, setAdmin] = useState(false)
  const [menu, setMenu] = useState(false)
  const [nickOpen, setNickOpen] = useState(false)
  const [ageFor, setAgeFor] = useState(null) // 나이대 고르기 창

  async function refreshMe() {
    try {
      const u = await api.getUser()
      setMe(u ? await api.me() : null)
    } catch { setMe(null) }
    setReady(true)
  }

  useEffect(() => {
    if (agreed) api.start().then(refreshMe).catch(() => setReady(true))
    else refreshMe()
    return api.onAuthChange(refreshMe)
  }, [])

  async function agree(nick) {
    try { localStorage.setItem('army-lounge:agreed', '1') } catch { /* noop */ }
    await api.start()
    if (nick) await api.setNickname(nick)
    setAgreed(true)
    await refreshMe()
  }

  function openSpace(id) {
    if (id === 'all') return setSpace('all')
    if (!me) return setAgreed(false)
    if (!me.age_group) return setAgeFor(id)
    if (canEnter(id, me.age_group)) setSpace(id)
  }

  const banned = me?.banned_until && new Date(me.banned_until) > new Date()

  if (admin && me?.is_admin) return <div className="app"><Admin onExit={() => setAdmin(false)} /></div>

  const menuEl = me && (
    <div className="top-menu">
      <button className="menu-btn" onClick={() => setMenu(!menu)} aria-label="메뉴">⋯</button>
      {menu && (
        <div className="pop">
          <button onClick={() => { setMenu(false); setNickOpen(true) }}>닉네임 바꾸기</button>
          {me.is_admin && <button onClick={() => { setMenu(false); setAdmin(true) }}>신고 관리</button>}
        </div>
      )}
    </div>
  )

  return (
    <div className="app lounge-app">
      {space === null ? (
        <Hub me={me} menu={menuEl} onOpen={openSpace} onNick={() => (me ? setNickOpen(true) : setAgreed(false))} />
      ) : (
        <>
          <header className="top">
            <button className="back" onClick={() => setSpace(null)} aria-label="공간 고르기로">←</button>
            <div className="space-title">
              <b>{spaceById(space).name}</b>
              <small>{space === 'all' ? '모든 아미가 함께' : space === 'teen' ? '10대만 이용' : '20대·30대 이상 성인 아미'}</small>
            </div>
            {menuEl}
          </header>
          <nav className="lounge-bar" aria-label="라운지 고르기">
            {LOUNGES.map((l) => (
              <button key={l.id} className={'lchip' + (lounge === l.id ? ' on' : '')} style={{ '--h': l.hue }}
                onClick={() => setLounge(l.id)} aria-pressed={lounge === l.id}>
                {l.name}
              </button>
            ))}
          </nav>
          <Feed key={space + lounge} space={space} lounge={lounge} me={me} banned={banned} onNeedJoin={() => setAgreed(false)} />
        </>
      )}

      {ready && !agreed && <RulesModal onConfirm={agree} />}
      {nickOpen && me && (
        <NickModal current={me.nickname} onClose={() => setNickOpen(false)}
          onSave={async (n) => { setMe(await api.setNickname(n)); setNickOpen(false) }} />
      )}
      {ageFor && (
        <AgeModal want={ageFor} onClose={() => setAgeFor(null)}
          onPick={async (a) => {
            const p = await api.setAge(a)
            setMe(p)
            setAgeFor(null)
            if (p.age_group) setSpace(canEnter(ageFor, p.age_group) ? ageFor : p.age_group)
          }} />
      )}
    </div>
  )
}

/* ---------------- 첫 화면: 공간 고르기 ---------------- */
function Hub({ me, menu, onOpen, onNick }) {
  return (
    <div className="hub">
      <header className="top">
        <div className="logo"><span className="logo-mark" aria-hidden />{APP_NAME}</div>
        {menu}
      </header>

      <section className="hub-hello">
        <button className="nick-chip" onClick={onNick}>
          {me?.nickname ? <>💜 {me.nickname}</> : '닉네임 정하기'}
          <span aria-hidden>✎</span>
        </button>
        <h1>어디서 이야기할까요?</h1>
        <p>가입 없이 바로, 멤버별 라운지에서 아미들과 이야기해요.</p>
      </section>

      <div className="spaces">
        {SPACES.map((s) => {
          const mine = me?.age_group
          const locked = s.id !== 'all' && mine && !canEnter(s.id, mine)
          const isMine = s.id !== 'all' && mine && canEnter(s.id, mine)
          return (
            <button key={s.id} className={'space-card sp-' + s.id + (locked ? ' locked' : '')} onClick={() => !locked && onOpen(s.id)} disabled={locked}>
              <span className="sp-emoji" aria-hidden>{s.emoji}</span>
              <span className="sp-text">
                <b>{s.name}</b>
                <small>{s.sub}</small>
              </span>
              <span className="sp-badge">
                {s.id === 'all' ? '누구나' : isMine ? (mine === s.id ? '내 공간' : '입장') : locked ? '🔒' : '입장'}
              </span>
            </button>
          )
        })}
      </div>

      <section className="rules hub-rules">
        <p>💜 모든 공간은 1:1 대화 없이 함께 보는 공개 대화예요.</p>
        <p>💜 10대 공간은 10대만, 20대·30대 이상 공간은 성인이면 둘 다 들어갈 수 있어요.</p>
        <p>💜 번호·링크·SNS·메신저 아이디는 자동으로 가려져요.</p>
      </section>
    </div>
  )
}

/* ---------------- 대화 ---------------- */
function Feed({ space, lounge, me, banned, onNeedJoin }) {
  const l = loungeById(lounge)
  const [msgs, setMsgs] = useState([])
  const [counts, setCounts] = useState({})
  const [loaded, setLoaded] = useState(false)
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [action, setAction] = useState(null)
  const [reportMsg, setReportMsg] = useState(null)
  const [picker, setPicker] = useState(null) // 이모티콘 고를 글
  const [toast, setToast] = useState('')
  const [err, setErr] = useState('')
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const lastId = useRef(0)
  const atBottom = useRef(true)

  const merge = (rows) => {
    if (!rows.length) return
    lastId.current = Math.max(lastId.current, ...rows.map((r) => r.id))
    setMsgs((prev) => {
      const seen = new Set(prev.map((x) => x.id))
      return [...prev, ...rows.filter((r) => !seen.has(r.id))].slice(-300)
    })
  }
  const flash = (t) => { setToast(t); setTimeout(() => setToast(''), 2500) }

  useEffect(() => {
    let alive = true
    let tick = 0
    const poll = async () => {
      try {
        const rows = await api.listLounge(space, lounge, lastId.current)
        if (!alive) return
        merge(rows)
        setLoaded(true)
        if (tick++ % 2 === 0) setCounts(await api.loungeCounts(space, lounge))
      } catch { if (alive) setLoaded(true) }
    }
    poll()
    const t = setInterval(poll, 2500)
    return () => { alive = false; clearInterval(t) }
  }, [space, lounge])

  useEffect(() => {
    if (atBottom.current) listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [msgs.length])

  async function send(e) {
    e?.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    setErr('')
    try {
      merge([await api.sendLounge(space, lounge, body.slice(0, 300), replyTo?.id ?? null)])
      setReplyTo(null)
      atBottom.current = true
    } catch (e2) {
      setErr(friendlyError(e2))
      setText(body)
    }
  }

  async function react(m, emoji) {
    if (!me) return onNeedJoin()
    const before = counts[m.id] ?? []
    const r = before.find((x) => x.emoji === emoji)
    if (!r?.mine && before.filter((x) => x.mine).length >= 5) return flash('한 글에 공감은 5개까지 남길 수 있어요')
    const next = r
      ? before.map((x) => (x.emoji !== emoji ? x : x.mine ? { ...x, cnt: x.cnt - 1, mine: false } : { ...x, cnt: x.cnt + 1, mine: true })).filter((x) => x.cnt > 0)
      : [...before, { emoji, cnt: 1, mine: true }]
    setCounts((c) => ({ ...c, [m.id]: next }))
    try { await api.react(m.id, emoji) } catch (e2) {
      setCounts((c) => ({ ...c, [m.id]: before }))
      flash(friendlyError(e2))
    }
  }

  async function report(reason) {
    await api.reportLounge(reportMsg.id, reason)
    setMsgs((prev) => prev.filter((x) => x.tag !== reportMsg.tag || x.mine))
    setReportMsg(null)
    flash('신고했어요. 이 사람의 글은 이제 보이지 않아요.')
  }

  return (
    <section className="feed" style={{ '--h': l.hue }}>
      <div className="feed-head">
        <b>{lounge === 'ANY' ? '전체 라운지' : `${l.name} 라운지`}</b>
      </div>

      <div className="feed-list" ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}>
        <div className="notice">
          <p>💜 글을 누르면 답글·공감·신고를 할 수 있어요.</p>
          <p>이름은 ‘닉네임#번호’로 보이고, 번호는 하루마다 바뀌어요. 번호·링크·SNS·메신저 아이디는 자동으로 가려져요.</p>
        </div>
        {loaded && msgs.length === 0 && <p className="empty-line">아직 대화가 없어요. 첫 인사를 남겨 보세요!</p>}
        {msgs.map((x, i) => {
          const prev = msgs[i - 1]
          const grouped = prev && prev.tag === x.tag && prev.nick === x.nick && !x.reply
          const rs = counts[x.id] ?? []
          return (
            <div key={x.id} className={'lrow' + (x.mine ? ' mine' : '') + (grouped ? ' grouped' : '')}>
              {!grouped && <span className="tag">{x.mine ? '나' : <>{x.nick}<em>#{x.tag}</em></>}</span>}
              <button className="lbody" onClick={() => setAction(x)} aria-label="답글·공감·신고">
                {x.reply && (
                  <span className="quote-in">
                    <b>↪ {x.reply.who}</b>
                    <span>{x.reply.body}</span>
                  </span>
                )}
                {x.body}
              </button>
              {rs.length > 0 && (
                <div className="reacts">
                  {rs.map((r) => (
                    <button key={r.emoji} className={'heart' + (r.mine ? ' on' : '')} onClick={() => react(x, r.emoji)} aria-label={`${r.emoji} 공감 ${r.cnt}`}>
                      {r.emoji} {r.cnt}
                    </button>
                  ))}
                  <button className="heart add" onClick={() => (me ? setPicker(x) : onNeedJoin())} aria-label="이모티콘 추가">＋</button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {toast && <p className="toast">{toast}</p>}

      {me && !banned ? (
        <form className="composer" onSubmit={send}>
          {replyTo && (
            <div className="reply-bar">
              <span><b>↪ {replyTo.mine ? '내 글' : `${replyTo.nick}#${replyTo.tag}`}</b>에게 답글 · {replyTo.body.slice(0, 30)}</span>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="답글 취소">✕</button>
            </div>
          )}
          {looksLikeContact(text) && <p className="composer-warn">번호·링크·SNS 아이디는 보내지면 자동으로 가려져요</p>}
          {err && <p className="composer-warn">{err}</p>}
          <div className="composer-row">
            <input ref={inputRef} value={text} maxLength={300} placeholder={replyTo ? '답글 쓰기' : '모두에게 보내기'}
              onChange={(e) => setText(e.target.value)} aria-label="메시지" />
            <button type="submit" className="send" disabled={!text.trim()} aria-label="보내기">↑</button>
          </div>
        </form>
      ) : (
        <div className="composer locked">
          {banned
            ? <p className="muted small" style={{ textAlign: 'center' }}>이용이 정지된 상태라 글을 쓸 수 없어요.</p>
            : <button className="cta" onClick={onNeedJoin}>대화 참여하기</button>}
        </div>
      )}

      {action && (
        <div className="sheet-bg" onClick={() => setAction(null)}>
          <div className="sheet action-sheet" onClick={(e) => e.stopPropagation()}>
            <p className="quote">{action.body}</p>
            <button onClick={() => {
              if (!me) { setAction(null); return onNeedJoin() }
              setReplyTo(action); setAction(null); setTimeout(() => inputRef.current?.focus(), 50)
            }}>↪ 답글 달기</button>
            <button onClick={() => {
              if (!me) { setAction(null); return onNeedJoin() }
              setPicker(action); setAction(null)
            }}>😀 이모티콘으로 공감하기</button>
            {!action.mine && (
              <button className="danger-text" onClick={() => {
                if (!me) { setAction(null); return onNeedJoin() }
                setReportMsg(action); setAction(null)
              }}>🚨 신고하기</button>
            )}
            <button className="cancel" onClick={() => setAction(null)}>닫기</button>
          </div>
        </div>
      )}

      {picker && (
        <EmojiPicker
          onClose={() => setPicker(null)}
          onPick={(e) => { react(picker, e); setPicker(null) }}
        />
      )}

      {reportMsg && <ReportSheet msg={reportMsg} onClose={() => setReportMsg(null)} onSubmit={report} />}
    </section>
  )
}

/* ---------------- 창들 ---------------- */
function EmojiPicker({ onClose, onPick }) {
  const [custom, setCustom] = useState('')
  const [err, setErr] = useState('')
  const ref = useRef(null)
  useEffect(() => { setTimeout(() => ref.current?.focus(), 50) }, [])
  const add = (v = custom) => {
    const e = firstEmoji(v)
    if (!e) return setErr('이모티콘을 하나 입력해 주세요')
    onPick(e)
  }
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>이모티콘으로 공감하기</h3>
        <p className="muted small">핸드폰 이모티콘 키보드에서 하나를 고르면 바로 남겨져요.</p>
        <div className="custom-emoji">
          <input
            ref={ref}
            value={custom}
            onChange={(e) => {
              const v = e.target.value
              setCustom(v)
              setErr('')
              if (firstEmoji(v)) add(v) // 이모티콘을 고르는 순간 바로 공감
            }}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="＋ 이모티콘 입력"
            aria-label="이모티콘 입력"
            maxLength={16}
          />
        </div>
        {err && <p className="error">{err}</p>}
      </div>
    </div>
  )
}

function RulesModal({ onConfirm }) {
  const [ok, setOk] = useState(false)
  const [nick, setNick] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  return (
    <div className="modal-bg">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rules-title">
        <h2 id="rules-title">아미 라운지에 오신 걸 환영해요 💜</h2>
        <label className="nick-field">
          <span>닉네임 <small>(나중에 바꿀 수 있어요)</small></span>
          <div className="input-row">
            <input maxLength={12} placeholder="예: 아미27" value={nick} onChange={(e) => setNick(e.target.value)} />
            <button type="button" className="sub-btn" onClick={() => setNick(randomNick())}>🎲 추천</button>
          </div>
        </label>

        <div className="privacy">
          <b>함께 지켜요</b>
          <ul className="rule-list">
            <li>누구나 볼 수 있는 공개 대화예요</li>
            <li>연락처 요구·만남 제안·성적인 대화는 금지예요</li>
            <li>번호·링크·SNS 아이디는 자동으로 가려져요</li>
            <li>불편한 글은 눌러서 신고하면 바로 안 보여요</li>
          </ul>
        </div>
        <label className="check">
          <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
          <span>만 14세 이상이며, 위 규칙을 지킬게요</span>
        </label>
        {err && <p className="error">{err}</p>}
        <button className="cta" disabled={!ok || busy}
          onClick={async () => {
            setBusy(true); setErr('')
            try { await onConfirm(nick.trim() || randomNick()) } catch (e) { setErr(friendlyError(e)); setBusy(false) }
          }}>
          {busy ? '들어가는 중…' : '확인'}
        </button>
      </div>
    </div>
  )
}

function NickModal({ current, onClose, onSave }) {
  const [nick, setNick] = useState(current ?? '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>닉네임 바꾸기</h3>
        <p className="muted small">1–12자. 연락처나 @·#은 쓸 수 없어요. 대화에는 ‘닉네임#번호’로 보여요.</p>
        <div className="input-row" style={{ marginTop: 14 }}>
          <input maxLength={12} value={nick} onChange={(e) => setNick(e.target.value)} placeholder="닉네임" />
          <button type="button" className="sub-btn" onClick={() => setNick(randomNick())}>🎲 추천</button>
        </div>
        {err && <p className="error">{err}</p>}
        <div className="sheet-actions">
          <button className="sub-btn" onClick={onClose}>취소</button>
          <button className="cta" disabled={!nick.trim() || busy}
            onClick={async () => { setBusy(true); setErr(''); try { await onSave(nick.trim()) } catch (e) { setErr(friendlyError(e)); setBusy(false) } }}>
            저장
          </button>
        </div>
      </div>
    </div>
  )
}

function AgeModal({ want, onClose, onPick }) {
  const [age, setAge] = useState(want)
  const [busy, setBusy] = useState(false)
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>내 나이대를 골라 주세요</h3>
        <p className="muted small">한 번 고르면 바꿀 수 없어요. 10대는 10대 공간만, 20대·30대 이상은 두 성인 공간을 모두 이용할 수 있어요. 전체 공간은 언제든 이용할 수 있어요.</p>
        <div className="age-pick">
          {Object.entries(AGE_LABEL).map(([id, label]) => (
            <button key={id} className={'age' + (age === id ? ' on' : '')} onClick={() => setAge(id)}>
              <b>{label}</b>
              <small>{id === 'teen' ? '14–19세' : id === 'adult_20' ? '20–29세' : '30세 이상'}</small>
            </button>
          ))}
        </div>
        <p className="tiny" style={{ marginTop: 10 }}>나이를 속이면 신고 대상이 돼요.</p>
        <div className="sheet-actions">
          <button className="sub-btn" onClick={onClose}>취소</button>
          <button className="cta" disabled={!age || busy} onClick={async () => { setBusy(true); await onPick(age) }}>
            {AGE_LABEL[age]}로 정하기
          </button>
        </div>
      </div>
    </div>
  )
}

function ReportSheet({ msg, onClose, onSubmit }) {
  const [reason, setReason] = useState(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>{msg.nick}#{msg.tag}의 글을 신고할까요?</h3>
        <p className="quote">{msg.body}</p>
        <p className="muted small">신고하면 이 사람의 글이 나에게 더 이상 보이지 않아요.</p>
        <div className="reasons">
          {REPORT_REASONS.map((r) => (
            <button key={r} className={'reason' + (reason === r ? ' on' : '')} onClick={() => setReason(r)}>{r}</button>
          ))}
        </div>
        <p className="tiny">위험한 상황이라면 경찰 112, 청소년이라면 1388(청소년 상담)에도 바로 알려주세요.</p>
        <div className="sheet-actions">
          <button className="sub-btn" onClick={onClose}>취소</button>
          <button className="cta danger" disabled={!reason || busy} onClick={async () => { setBusy(true); await onSubmit(reason) }}>신고하기</button>
        </div>
      </div>
    </div>
  )
}
