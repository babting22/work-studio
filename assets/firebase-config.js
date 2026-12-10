/* ============================================================================
 * 루아에프앤비(밥상충전소) 사내 워크스페이스 · 비밀번호 잠금 & Firebase 공용 설정
 * ============================================================================
 * [직원 배포 방법]
 * 1. 아래 ACCESS_PIN 을 원하시는 사내 공용 비밀번호로 변경하세요. (기본값: ruah2026)
 * 2. Firebase 콘솔(https://console.firebase.google.com)에서 웹 앱을 추가하고
 *    발급된 firebaseConfig 값을 아래 FIREBASE_CONFIG 안에 붙여넣으세요.
 * 3. 이 파일을 GitHub에 함께 업로드(커밋)하면 모든 직원이 별도 설정 없이
 *    비밀번호만 입력해 실시간으로 데이터를 공유할 수 있습니다.
 *    (이 파일이 비어 있어도 좌측 하단 [Firebase 연동 · 잠금 설정] 창에서
 *     브라우저별로 직접 입력해 바로 테스트하실 수 있습니다.)
 */
window.RUAH_CLOUD_CONFIG = {
  // 사내 공용 비밀번호 (직원 입장용)
  ACCESS_PIN: 'ruah2026',

  // 잠금 화면 표시 문구
  COMPANY_NAME: '(주)루아에프앤비 · 밥상충전소',
  LOCK_SUBTITLE: '사내 임직원 전용 업무 자동화 워크스페이스입니다.',

  // 같은 WORKSPACE_ID 를 사용하는 직원끼리 정산·상세페이지·블로그·숏츠가 실시간 동기화됩니다.
  WORKSPACE_ID: 'ruah-main',

  // 텔레그램 지시·보고용 Cloudflare Worker 주소 (배포 완료 · 전 직원 자동 연결)
  TELEGRAM_WORKER_URL: 'https://ruah-telegram-bot.eaststar78.workers.dev',

  // Google Drive & Google Sheets 자동 백업용 Apps Script 웹 앱 주소 (배포 완료 · 전 직원 자동 연결)
  DRIVE_BRIDGE_URL: 'https://script.google.com/macros/s/AKfycbwk0HtKea9weNcLRS03BAxHGukif-PWP4bwAbJfmLKHMK-J-1HVoANs-o03E_jz8Go1AA/exec',

  // Firebase 콘솔(ruah-fnb-studio) 웹 앱 연동 설정 (자동 설정 완료)
  FIREBASE_CONFIG: {
    apiKey: 'AIzaSyDihjFKfU1lJGexxBe2_-qIAFQc3U7hsAI',
    authDomain: 'ruah-fnb-studio.firebaseapp.com',
    projectId: 'ruah-fnb-studio',
    storageBucket: 'ruah-fnb-studio.firebasestorage.app',
    messagingSenderId: '955550339043',
    appId: '1:955550339043:web:e107c0cb8582e193051ad6',
    measurementId: 'G-79055RKB8B'
  }
};
