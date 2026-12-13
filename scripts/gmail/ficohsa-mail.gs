// MFH-FICOHSA-MAIL-GS-V1
// Google Apps Script — Ficohsa 카드 구매 알림 메일(신용 = 문자 백업, 직불 3070 = 메일만 옴) → MFH 승인대기.
// 설정: 스크립트 속성 APP_URL(https://…) · MAIL_INGEST_TOKEN. 절차 = docs/MFH-GMAIL-INGEST.md
// 권한: Gmail 읽기 전용. 메일을 바꾸거나 지우지 않는다. 보내는 값 = 메일 id · 시각 · 카드 끝 4자리 · 통화 · 금액 · 상점.
// 실행: testDry() 저장 없는 시험 → install() 10분 트리거 설치. 중지 = uninstall()

var QUERY =
  '{(from:Notificaciones_Ficohsa@ficohsa.com subject:"compra tarjeta de crédito") ' +
  '(from:notificaciones_ficohsa@ficohsa2.hn subject:"compra tarjeta de débito")} newer_than:3d'

function collect() { run_(false) }
function testDry() { run_(true) }

function install() {
  uninstall()
  ScriptApp.newTrigger('collect').timeBased().everyMinutes(10).create()
  console.log('10분 트리거를 설치했습니다.')
}

function uninstall() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'collect') ScriptApp.deleteTrigger(t)
  })
}

function run_(dry) {
  var props = PropertiesService.getScriptProperties()
  var url = props.getProperty('APP_URL')
  var token = props.getProperty('MAIL_INGEST_TOKEN')
  if (!url || !token) throw new Error('스크립트 속성 APP_URL · MAIL_INGEST_TOKEN 을 먼저 넣으세요.')

  // 메시지 단위로 조회한다(Gmail 이 같은 제목을 한 스레드로 묶으므로).
  var ids = []
  var page
  do {
    var r = Gmail.Users.Messages.list('me', { q: QUERY, maxResults: 100, pageToken: page })
    ;(r.messages || []).forEach(function (m) { ids.push(m.id) })
    page = r.nextPageToken
  } while (page)

  var items = []
  var failed = []
  ids.forEach(function (id) {
    var m = Gmail.Users.Messages.get('me', id, { format: 'full' })
    var p = parseMail_(bodyText_(m.payload))
    if (!p) { failed.push(id); return }
    p.id = id
    p.at = new Date(Number(m.internalDate)).toISOString()
    items.push(p)
  })

  if (items.length) {
    var res = UrlFetchApp.fetch(url.replace(/\/$/, '') + '/api/accounting/mail-ingest' + (dry ? '?dry=1' : ''), {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({ items: items.slice(0, 300) }),
      muteHttpExceptions: true,
      followRedirects: false,
    })
    console.log('메일 ' + ids.length + '건 · 응답 ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 1500))
    if (res.getResponseCode() !== 200) throw new Error('앱 전송 실패 ' + res.getResponseCode())
  } else console.log('해당 메일 없음(' + ids.length + '건)')

  // 은행이 메일 형식을 바꾸면 여기서 실패로 남는다 → Google 이 실패 알림 메일을 보낸다.
  if (failed.length) throw new Error('해석하지 못한 메일 ' + failed.length + '건: ' + failed.slice(0, 5).join(', '))
}

// 본문(html 우선, 없으면 plain) → 태그 없는 한 줄 글자.
function bodyText_(payload) {
  var found = { html: '', plain: '' }
  ;(function walk(p) {
    if (!p) return
    if (p.body && p.body.data) {
      var bytes = typeof p.body.data === 'string' ? Utilities.base64DecodeWebSafe(p.body.data) : p.body.data
      var s = Utilities.newBlob(bytes).getDataAsString('UTF-8')
      if (p.mimeType === 'text/html') found.html += s
      else if (p.mimeType === 'text/plain') found.plain += s
    }
    ;(p.parts || []).forEach(walk)
  })(payload)
  return found.html || found.plain
}

// 순수 함수 — 카드 구매 알림이 아니면 null(상환 알림 제외). 직불 메일은 '****' 앞 공백이 없고 연도가 0026 으로 온다.
function parseMail_(raw) {
  var t = raw
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&eacute;|&#233;/g, 'é')
    .replace(/&iacute;|&#237;/g, 'í')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\|/g, ' ')
    .replace(/\*(Monto|Comercio|D[^\s*]{1,3}a)\*/g, '$1')
    .replace(/\s+/g, ' ')
  var m = t.match(/compra con tu Tarjeta de (?:Cr|D)\S{1,3}(?:dito|bito) ?\*+ ?(\d{4}) Monto:? (HNL|USD|KRW) ?([\d,]+(?:\.\d{1,2})?) Comercio:? (.+?) D\S{1,3}a:? \d{1,2}\/\d{1,2}\/\d{4}/)
  if (!m) return null
  return { card: m[1], currency: m[2], amount: Number(m[3].replace(/,/g, '')), merchant: m[4].trim() }
}
