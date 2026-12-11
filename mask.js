// 서버(schema.sql의 mask_contact)와 같은 규칙. 체험 모드와 입력 중 안내용.
const IDS = '카톡|카카오톡|카톡아이디|오픈채팅|오픈톡|kakao|라인|line|텔레|텔레그램|telegram|인스타|insta|instagram|디엠|dm|트위터|twitter|엑스아이디|디코|디스코드|discord'

export function maskContact(t) {
  let r = t.replace(/0\s*1\s*[016789][\s.\-]*[0-9]{3,4}[\s.\-]*[0-9]{4}/g, '[번호 가림]')
  r = r.replace(/(https?:\/\/|www\.)\S+/gi, '[링크 가림]')
  r = r.replace(/\S+\.(com|net|kr|me|ly|io|gg|co)(\/\S*)?/gi, '[링크 가림]')
  r = r.replace(new RegExp(`((${IDS})[\\s:：]*)+(아이디|id)?[\\s:：]*@?[A-Za-z0-9_.\\-]{3,}`, 'gi'), '[아이디 가림]')
  r = r.replace(/@[A-Za-z0-9_.]{3,}/g, '[아이디 가림]')
  return r
}

export const looksLikeContact = (t) => maskContact(t) !== t
