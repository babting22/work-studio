/**
 * 밥상충전소 소싱 페이지 이메일 발송기 (Google Apps Script)
 *
 * 설치 방법
 * 1. 회사 Gmail 계정으로 https://script.google.com 접속 → 새 프로젝트
 * 2. 이 코드 전체를 붙여넣기
 * 3. 아래 SECRET_TOKEN 값을 본인만 아는 긴 문자열로 바꾸기
 *    (소싱 페이지 발송 설정의 API 키 칸에 같은 값을 입력)
 * 4. 배포 → 새 배포 → 유형: 웹 앱
 *    - 실행 계정: 나
 *    - 액세스 권한: 모든 사용자
 * 5. 배포 후 나오는 웹 앱 URL을 소싱 페이지 발송 설정의 엔드포인트 칸에 입력
 *
 * 주의: 코드를 수정하면 새 버전으로 다시 배포해야 반영됩니다.
 * 발송 한도는 Gmail 계정 정책(일반 계정 하루 100통, Workspace 2,000통)을 따릅니다.
 */

const SECRET_TOKEN = 'CHANGE_ME_TO_A_LONG_RANDOM_STRING';

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || '{}');

    if (!data.token || data.token !== SECRET_TOKEN) {
      Logger.log('거부: 토큰 불일치');
      return jsonResponse({ ok: false, error: '인증 토큰이 일치하지 않습니다.' });
    }

    const to = String(data.to || '').trim();
    const subject = String(data.subject || '').trim();
    const body = String(data.body || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return jsonResponse({ ok: false, error: '수신 이메일 주소가 올바르지 않습니다.' });
    }
    if (!subject || !body) {
      return jsonResponse({ ok: false, error: '제목과 본문이 필요합니다.' });
    }

    const options = {};
    if (data.fromName) options.name = String(data.fromName);
    if (data.replyTo) options.replyTo = String(data.replyTo);

    Logger.log('발송 시도: ' + to);
    GmailApp.sendEmail(to, subject, body, options);
    Logger.log('발송 완료: ' + to);

    return jsonResponse({ ok: true, to: to, sentAt: new Date().toISOString() });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() {
  return jsonResponse({ ok: true, service: 'babsang-sourcing-email-sender' });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** 편집기에서 이 함수를 실행하면 본인 계정으로 테스트 메일을 보내 권한을 확인합니다. */
function testSend() {
  const me = Session.getActiveUser().getEmail();
  GmailApp.sendEmail(me, '[밥상충전소] 발송기 테스트', '이 메일이 보이면 발송 권한이 정상입니다.');
  Logger.log('테스트 발송 완료: ' + me);
}
