/* ============================================================================
 * 밥상충전소 입점 후보 소싱 — 주간 조사 결과 공용 데이터
 * ----------------------------------------------------------------------------
 * 갱신 규칙 (총괄 '바비'가 매주 월요일 오전 9시 조사 후 이 파일만 갱신해 푸시)
 * - version 은 갱신할 때마다 1씩 올린다. 브라우저는 저장된
 *   appliedResearchVersion 보다 version 이 클 때만 병합한다(멱등).
 * - products / suppliers / runs 항목에는 고정 id 를 부여한다.
 *   같은 업체·상품은 다음 조사에서도 같은 id 를 유지해야 중복이 생기지 않는다.
 * - 확인 불가 지표는 null 로 둔다. 추정치를 실제 수치처럼 적지 않는다.
 * - 모든 수치·연락처·인증 정보에는 출처 URL(sources)과 확인일(checkedAt)이
 *   있어야 한다. 출처 없는 값은 넣지 않는다.
 * - 좋아요 수, 검색 관심도, 구매 건수, 상품평은 서로 다른 지표로 구분한다.
 *   누적 구매 건수를 최근 기간 실적으로 적지 않는다(기간은 purchasesPeriod).
 * - 이메일·전화는 공식 홈페이지/공식 판매자 정보에 공개된 것만 적는다.
 *   추측·생성 금지.
 * - 운영자 입력 필드(상태 stage/proposalStatus, 메모 memo, 점수 scores,
 *   순위 rank/rankOrder, 고정 pinned, 이메일 초안)는 병합 시 보존되므로
 *   이 파일에 적어도 덮어쓰지 않는다.
 * ========================================================================== */
window.RUAH_SOURCING_RESEARCH = {
  "version": 3,
  "researchedAt": "2026-12-28",
  "periodDays": 15,
  "period": "2026-12-14 ~ 2026-12-28",
  "products": [
    {
      "id": "prod-jeju-gamgyul",
      "name": "제주 감귤 (조생·타이벡)",
      "rank": 0.1,
      "prevRank": 3,
      "provisional": true,
      "note": "잠정 1위 · 지마켓 베스트 12/14 감귤 상품 3건(TOP17·18·29), 12/27 2건(TOP14·28) 반복 진입. 우체국쇼핑 12월 인기 상품에도 감귤 다수. 구매 건수·SNS 좋아요·검색 관심도는 확인 불가.",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "likes": null,
        "searchInterest": null,
        "checkedAt": "2026-12-28"
      },
      "evidence": "쇼핑몰 베스트 순위(기간 내 2회 스냅샷) + 우체국쇼핑 인기 노출. 상품평·구매 건수는 상품별 누적이라 순위 근거에서 제외.",
      "sources": [
        {
          "label": "지마켓 베스트셀러 스냅샷 2026-12-14",
          "url": "https://1bang.kr/posts/shopping-best/%EC%A7%88%EB%A7%88%EC%BC%93-%EB%B2%A0%EC%8A%A4%ED%8A%B8%EC%85%80%EB%9F%AC-%EC%8B%A4%EC%8B%9C%EA%B0%84-%EC%88%9C%EC%9C%84-12%EC%9B%94-14%EC%9D%BC-%EC%98%A4%ED%9B%84-%EA%B8%B0%EC%A4%80-1004511",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "지마켓 베스트셀러 스냅샷 2026-12-27",
          "url": "https://1bang.kr/posts/shopping-best/%EC%A7%88%EB%A7%88%EC%BC%93-%EB%B2%A0%EC%8A%A4%ED%8A%B8%EC%85%80%EB%9F%AC-%EC%8B%A4%EC%8B%9C%EA%B0%84-%EC%88%9C%EC%9C%84-12%EC%9B%94-27%EC%9D%BC-%EC%98%A4%ED%9B%84-%EA%B8%B0%EC%A4%80-1006672",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "우체국쇼핑 메인(12월 인기TOP)",
          "url": "https://msijang.epost.go.kr/fo/main/main.do",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "id": "prod-pohang-gwamegi",
      "name": "포항 구룡포 과메기",
      "rank": 0.2,
      "prevRank": 2,
      "provisional": true,
      "note": "잠정 2위 · 12/25 기준 대표 상품(야채세트 10미) 평점 4.5·상품평 3,628건(누적, 최근 15일 실적 아님). 겨울 제철·연말 안주 수요. 구매 건수·SNS 좋아요 확인 불가.",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": 3628,
        "rating": 4.5,
        "likes": null,
        "searchInterest": null,
        "checkedAt": "2026-12-28"
      },
      "evidence": "대표 상품 누적 상품평·평점(2026-12-25 확인분 인용)과 제철 수요. 누적 수치를 기간 실적으로 취급하지 않음.",
      "sources": [
        {
          "label": "겨울 제철 농수산물 TOP3 (2026-12-25 기준 가격·평점·리뷰)",
          "url": "https://dwaejisajang.wordpress.com/2026/12/25/winter-seasonal-food-top3/",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "제철로그 12월 마지막 주 장보기(2026-12-27 확인)",
          "url": "https://jechullog.com/magazine/letter-2026-12-5/",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "id": "prod-tongyeong-gul",
      "name": "통영 생굴",
      "rank": 0.3,
      "prevRank": null,
      "provisional": true,
      "note": "잠정 3위 · 신규 진입. 해양수산부 2026년 12월 이달의 수산물, 12/22 수협 온라인 통영산 생굴 20% 할인 보도, 우체국쇼핑 대표 상품 평점 10점·2,000건(누적 표기). 냉장 단기 유통·생식 안전 확인 필요.",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": 2000,
        "rating": null,
        "likes": null,
        "searchInterest": null,
        "checkedAt": "2026-12-28"
      },
      "evidence": "공식 제철 선정 + 기간 내 할인 판매 보도 + 우체국쇼핑 상품평 표기(누적). 평점은 10점 만점 표기라 5점 환산하지 않음.",
      "sources": [
        {
          "label": "해양수산부 12월 이달의 수산물 굴·숭어(정부24)",
          "url": "https://www.gov.kr/portal/ntnadmNews/4915428?&pageIndex=68&hideurl=N",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "뉴시스 2026-12-22 수협 굴 온라인 할인",
          "url": "https://mobile.newsis.com/view/NISX20261222_0003919406",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "우체국쇼핑 바다드림 생굴 상품 목록",
          "url": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=100006570",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "id": "prod-honey-goguma",
      "name": "국내산 꿀고구마",
      "rank": 0.4,
      "prevRank": 1,
      "provisional": true,
      "note": "잠정 4위 · 지마켓 베스트 12/14 꿀고구마 2건(TOP28·33), 12/27 1건(TOP30). 초기 후보 1위에서 하락(감귤·과메기·굴 근거가 더 강함). 구매 건수·SNS 좋아요 확인 불가.",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "likes": null,
        "searchInterest": null,
        "checkedAt": "2026-12-28"
      },
      "evidence": "쇼핑몰 베스트 순위 반복 진입(기간 내 2회 스냅샷). 해남 고구마는 지리적표시 제42호(품목 기준, 개별 업체 인증 아님).",
      "sources": [
        {
          "label": "지마켓 베스트셀러 스냅샷 2026-12-14",
          "url": "https://1bang.kr/posts/shopping-best/%EC%A7%88%EB%A7%88%EC%BC%93-%EB%B2%A0%EC%8A%A4%ED%8A%B8%EC%85%80%EB%9F%AC-%EC%8B%A4%EC%8B%9C%EA%B0%84-%EC%88%9C%EC%9C%84-12%EC%9B%94-14%EC%9D%BC-%EC%98%A4%ED%9B%84-%EA%B8%B0%EC%A4%80-1004511",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "지마켓 베스트셀러 스냅샷 2026-12-27",
          "url": "https://1bang.kr/posts/shopping-best/%EC%A7%88%EB%A7%88%EC%BC%93-%EB%B2%A0%EC%8A%A4%ED%8A%B8%EC%85%80%EB%9F%AC-%EC%8B%A4%EC%8B%9C%EA%B0%84-%EC%88%9C%EC%9C%84-12%EC%9B%94-27%EC%9D%BC-%EC%98%A4%ED%9B%84-%EA%B8%B0%EC%A4%80-1006672",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "지리적표시 목록(해남 고구마 42호·상주 곶감 12호)",
          "url": "https://ko.wikipedia.org/wiki/%EB%8C%80%ED%95%9C%EB%AF%BC%EA%B5%AD%EC%9D%98_%EC%A7%80%EB%A6%AC%EC%A0%81_%ED%91%9C%EC%8B%9C",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "id": "prod-sangju-gotgam",
      "name": "상주곶감 (반건시·건시 선물세트)",
      "rank": 0.5,
      "prevRank": null,
      "provisional": true,
      "note": "잠정 5위 · 신규 진입. 12/25 기준 대표 선물세트 평점 4.0·상품평 3,216건(누적), 우체국쇼핑 반건시 선물세트 다수 판매 중. 설 선물 수요 구간. 구매 건수·SNS 좋아요 확인 불가.",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": 3216,
        "rating": 4.0,
        "likes": null,
        "searchInterest": null,
        "checkedAt": "2026-12-28"
      },
      "evidence": "대표 상품 누적 상품평·평점(2026-12-25 확인분)과 우체국쇼핑 판매 노출. 상주 곶감은 지리적표시 제12호(품목 기준).",
      "sources": [
        {
          "label": "겨울 제철 농수산물 TOP3 (2026-12-25 기준)",
          "url": "https://dwaejisajang.wordpress.com/2026/12/25/winter-seasonal-food-top3/",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "우체국쇼핑 상주곶감촌 반건시 상품·판매자 정보",
          "url": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=11153301&goodsDispTypeCd&goodsDispTypeDtlCd&pavlnDivCd=01&ctgryCd=101203301&searchTermCd=%EC%83%81%EC%A3%BC%EA%B3%B6%EA%B0%90%EC%B4%8C",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "지리적표시 목록(상주 곶감 12호)",
          "url": "https://ko.wikipedia.org/wiki/%EB%8C%80%ED%95%9C%EB%AF%BC%EA%B5%AD%EC%9D%98_%EC%A7%80%EB%A6%AC%EC%A0%81_%ED%91%9C%EC%8B%9C",
          "checkedAt": "2026-12-28"
        }
      ]
    }
  ],
  "suppliers": [
    {
      "origin": "제주(판매자 소재지 기준, 개별 상품 원산지 재확인 필요)",
      "producer": "",
      "manufacturer": "",
      "processor": "",
      "distributor": "",
      "seller": "㈜올찬농업회사법인",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "재검증 필요",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "satisfaction": "",
        "price": "",
        "spec": "",
        "salesStatus": "",
        "checkedAt": "2026-12-28",
        "sourceUrl": ""
      },
      "quality": {
        "variety": "",
        "method": "",
        "packaging": "",
        "storage": "",
        "expiry": "",
        "pros": "",
        "cons": "",
        "unverified": "품질·인증 근거 재검증 필요"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-allchan",
      "productName": "제주 감귤 (조생·타이벡)",
      "company": "㈜올찬농업회사법인",
      "region": "제주 제주시",
      "roles": [
        "역할 확인 필요"
      ],
      "researchPriority": "우선 제안 후보(조건 확인 후)",
      "contact": {
        "email": "info@allchan.com",
        "phone": "",
        "homepage": "",
        "form": "",
        "emailType": "공식 판매자 정보 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=51047903"
      },
      "unknowns": [
        "직접 재배와 계약농가 매입 비중은 어떻게 되나요?",
        "GAP·친환경 인증 적용 품목과 유효기간은 무엇인가요?",
        "공식 홈페이지(company.html) 자동 접근이 403으로 막혀 전화번호를 이번 조사에서 재확인하지 못했습니다."
      ],
      "sources": [
        {
          "label": "우체국쇼핑 판매자 정보(올찬농업회사법인)",
          "url": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=51047903",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "경북 포항 구룡포(공식 소개 기준)",
      "producer": "",
      "manufacturer": "구룡포장원과메기(공식 소개에서 가공·생산 표기)",
      "processor": "",
      "distributor": "",
      "seller": "",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "재검증 필요",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "satisfaction": "",
        "price": "",
        "spec": "",
        "salesStatus": "",
        "checkedAt": "2026-12-28",
        "sourceUrl": ""
      },
      "quality": {
        "variety": "",
        "method": "",
        "packaging": "",
        "storage": "",
        "expiry": "",
        "pros": "",
        "cons": "",
        "unverified": "품질·인증 근거 재검증 필요"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-jangwon-gwamegi",
      "productName": "포항 구룡포 과메기",
      "company": "구룡포장원과메기",
      "region": "경북 포항",
      "roles": [
        "직접 제조·가공업체",
        "역할 확인 필요"
      ],
      "researchPriority": "우선 제안 후보(조건 확인 후)",
      "contact": {
        "email": "",
        "phone": "054-252-2120",
        "homepage": "https://www.myeongka.co.kr/",
        "form": "",
        "emailType": "확인 불가(공식 공개 이메일 미확인)",
        "sourceUrl": "https://www.myeongka.co.kr/contents/company.html"
      },
      "unknowns": [
        "자체 덕장·가공시설을 직접 운영하나요?",
        "제조원·가공원 표시는 어떻게 되나요?",
        "공식 공개 이메일이 확인되지 않아 이메일 제안 전 전화 확인이 필요합니다."
      ],
      "sources": [
        {
          "label": "구룡포장원과메기 공식 소개",
          "url": "https://www.myeongka.co.kr/contents/company.html",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "",
      "producer": "",
      "manufacturer": "",
      "processor": "",
      "distributor": "",
      "seller": "구룡포904수산",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "재검증 필요",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "satisfaction": "",
        "price": "",
        "spec": "",
        "salesStatus": "",
        "checkedAt": "2026-12-28",
        "sourceUrl": ""
      },
      "quality": {
        "variety": "",
        "method": "",
        "packaging": "",
        "storage": "",
        "expiry": "",
        "pros": "",
        "cons": "",
        "unverified": "품질·인증 근거 재검증 필요"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-904-gwamegi",
      "productName": "포항 구룡포 과메기",
      "company": "구룡포904수산",
      "region": "경북 포항",
      "roles": [
        "역할 확인 필요"
      ],
      "contact": {
        "email": "pine5904@naver.com",
        "phone": "",
        "homepage": "",
        "form": "",
        "emailType": "공식 판매자 정보 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=EA1014362&goodsDispTypeCd=&goodsDispTypeDtlCd=&pavlnDivCd=02"
      },
      "unknowns": [
        "직접 건조·가공하나요, 매입 판매인가요?",
        "우체국쇼핑 해당 상품은 확인 시점 일시품절이었습니다."
      ],
      "sources": [
        {
          "label": "우체국쇼핑 구룡포904수산 상품·판매자 정보",
          "url": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=EA1014362&goodsDispTypeCd=&goodsDispTypeDtlCd=&pavlnDivCd=02",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "경남 통영(상품 표기 기준)",
      "producer": "",
      "manufacturer": "",
      "processor": "",
      "distributor": "",
      "seller": "통영어부수산",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "재검증 필요",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "satisfaction": "",
        "price": "",
        "spec": "",
        "salesStatus": "",
        "checkedAt": "2026-12-28",
        "sourceUrl": ""
      },
      "quality": {
        "variety": "",
        "method": "",
        "packaging": "",
        "storage": "",
        "expiry": "",
        "pros": "",
        "cons": "",
        "unverified": "품질·인증 근거 재검증 필요"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-eobu-gul",
      "productName": "통영 생굴",
      "company": "통영어부수산",
      "region": "경남 통영",
      "roles": [
        "역할 확인 필요"
      ],
      "contact": {
        "email": "eobususan@naver.com",
        "phone": "",
        "homepage": "",
        "form": "",
        "emailType": "공식 판매자 정보 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=G1022833&pavlnDivCd=05&goodsDispTypeCd&goodsDispTypeDtlCd&ctgryCd=102207302"
      },
      "unknowns": [
        "양식 생산자인지 경매 매입 유통인지 확인이 필요합니다.",
        "생식용/가열조리용 구분과 냉장 배송·소비기한 조건은 무엇인가요?",
        "우체국쇼핑 해당 상품은 확인 시점 일시품절이었습니다."
      ],
      "sources": [
        {
          "label": "우체국쇼핑 통영어부수산 생굴 상품·판매자 정보",
          "url": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=G1022833&pavlnDivCd=05&goodsDispTypeCd&goodsDispTypeDtlCd&ctgryCd=102207302",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "전남 해남(판매자 소재지 기준)",
      "producer": "",
      "manufacturer": "",
      "processor": "",
      "distributor": "",
      "seller": "농업회사법인주식회사 늘해랑",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "재검증 필요",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "satisfaction": "",
        "price": "",
        "spec": "",
        "salesStatus": "",
        "checkedAt": "2026-12-28",
        "sourceUrl": ""
      },
      "quality": {
        "variety": "",
        "method": "",
        "packaging": "",
        "storage": "",
        "expiry": "",
        "pros": "",
        "cons": "",
        "unverified": "품질·인증 근거 재검증 필요"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-neulhaerang",
      "productName": "국내산 꿀고구마",
      "company": "농업회사법인주식회사 늘해랑",
      "region": "전남 해남",
      "roles": [
        "역할 확인 필요"
      ],
      "researchPriority": "우선 제안 후보(조건 확인 후)",
      "contact": {
        "email": "sihek@naver.com",
        "phone": "",
        "homepage": "",
        "form": "",
        "emailType": "공식 판매자 정보 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=100008768"
      },
      "unknowns": [
        "직접 재배 비율과 계약농가 매입 비중은 어떻게 되나요?",
        "지리적표시(해남 고구마) 사용 자격·인증 범위는 무엇인가요?"
      ],
      "sources": [
        {
          "label": "우체국쇼핑 판매자 정보(늘해랑)",
          "url": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=100008768",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "감: 경북 상주(상품 표기)",
      "producer": "",
      "manufacturer": "",
      "processor": "",
      "distributor": "",
      "seller": "상주곶감촌",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "재검증 필요",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "satisfaction": "",
        "price": "",
        "spec": "",
        "salesStatus": "",
        "checkedAt": "2026-12-28",
        "sourceUrl": ""
      },
      "quality": {
        "variety": "",
        "method": "",
        "packaging": "",
        "storage": "",
        "expiry": "",
        "pros": "",
        "cons": "",
        "unverified": "품질·인증 근거 재검증 필요"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-sangju-gotgamchon",
      "productName": "상주곶감 (반건시·건시 선물세트)",
      "company": "상주곶감촌",
      "region": "경북 상주",
      "roles": [
        "역할 확인 필요"
      ],
      "researchPriority": "우선 제안 후보(조건 확인 후)",
      "contact": {
        "email": "gam7000@naver.com",
        "phone": "",
        "homepage": "",
        "form": "",
        "emailType": "공식 판매자 정보 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=11153301&goodsDispTypeCd&goodsDispTypeDtlCd&pavlnDivCd=01&ctgryCd=101203301&searchTermCd=%EC%83%81%EC%A3%BC%EA%B3%B6%EA%B0%90%EC%B4%8C"
      },
      "unknowns": [
        "직접 재배·건조 가공인지 매입 판매인지 확인이 필요합니다.",
        "지리적표시(상주 곶감) 사용 자격과 냉동 보관·배송 조건은 무엇인가요?"
      ],
      "sources": [
        {
          "label": "우체국쇼핑 상주곶감촌 반건시 상품·판매자 정보",
          "url": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=11153301&goodsDispTypeCd&goodsDispTypeDtlCd&pavlnDivCd=01&ctgryCd=101203301&searchTermCd=%EC%83%81%EC%A3%BC%EA%B3%B6%EA%B0%90%EC%B4%8C",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "",
      "producer": "상주아람곶감 영농조합법인(상품정보 생산자 표기)",
      "manufacturer": "",
      "processor": "",
      "distributor": "",
      "seller": "",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "재검증 필요",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": null,
        "rating": null,
        "satisfaction": "",
        "price": "",
        "spec": "",
        "salesStatus": "",
        "checkedAt": "2026-12-28",
        "sourceUrl": ""
      },
      "quality": {
        "variety": "",
        "method": "",
        "packaging": "",
        "storage": "",
        "expiry": "",
        "pros": "",
        "cons": "",
        "unverified": "품질·인증 근거 재검증 필요"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-sangju-aram",
      "productName": "상주곶감 (반건시·건시 선물세트)",
      "company": "상주아람곶감 영농조합법인",
      "region": "경북 상주",
      "roles": [
        "생산자단체 및 농협",
        "역할 확인 필요"
      ],
      "contact": {
        "email": "",
        "phone": "054-536-7319",
        "homepage": "",
        "form": "",
        "emailType": "확인 불가(공식 공개 이메일 미확인)",
        "sourceUrl": "https://mall.epost.go.kr/mo/goods/goodsDetailView.do?goodsCd=G1015656&pavlnDivCd=05&goodsDispTypeCd&goodsDispTypeDtlCd&ctgryCd=101203301"
      },
      "unknowns": [
        "영농조합법인 구성 농가의 직접 생산 범위와 B2B 공급 조건은 무엇인가요?",
        "공식 공개 이메일이 확인되지 않았습니다."
      ],
      "sources": [
        {
          "label": "우체국쇼핑 상주곶감 선물세트 상품정보(생산자 표기)",
          "url": "https://mall.epost.go.kr/mo/goods/goodsDetailView.do?goodsCd=G1015656&pavlnDivCd=05&goodsDispTypeCd&goodsDispTypeDtlCd&ctgryCd=101203301",
          "checkedAt": "2026-12-28"
        }
      ]
    }
  ],
  "runs": [
    {
      "id": "run-2026-12-28",
      "at": "2026-12-28",
      "keyword": "",
      "periodDays": 15,
      "channels": [
        "지마켓 베스트 스냅샷",
        "우체국쇼핑",
        "해양수산부·정부24",
        "뉴스(뉴시스)",
        "제철 자료"
      ],
      "status": "완료",
      "message": "첫 주간 조사(잠정 순위). 기간 2026-12-14~12-28 공개 지표 기준 상위 5: 제주 감귤, 포항 구룡포 과메기, 통영 생굴, 국내산 꿀고구마, 상주곶감. SNS 좋아요·검색 관심도·구매 건수는 확인 불가로 두고 추정하지 않았으며, 상품평은 누적 수치임을 명시했습니다.",
      "changes": [
        "신규 진입: 통영 생굴(3위), 상주곶감(5위) — 초기 예시 후보에 없던 상품",
        "순위 변화(초기 예시 후보 대비): 제주 감귤 3위→1위, 국내산 꿀고구마 1위→4위, 과메기 2위 유지",
        "상위 5 제외: 떡국떡·쌀·해각포 — 기간 내 근거가 상대적으로 약해 이번 순위에서 제외(떡국떡은 새해 수요로 다음 조사 재확인)",
        "새 업체: 구룡포904수산, 통영어부수산, 상주곶감촌, 상주아람곶감 영농조합법인",
        "확인 불가: SNS 좋아요(SNS 직접 지표 수집 실패), 검색 관심도, 구매 건수, 업체별 GAP·친환경·식품안전나라 인증(자동 조회 미연동)"
      ]
    }
  ],
  "notes": "2026-12-28 첫 주간 조사(잠정 순위). 좋아요·검색 관심도·구매 건수·상품평은 서로 다른 지표로 구분했고, 확인 불가 지표는 null로 두었습니다. 상품평·평점은 대표 상품 누적 수치이며 최근 15일 실적이 아닙니다. 연락처는 우체국쇼핑 공식 판매자 정보와 공식 소개 페이지의 공개 정보만 수록했습니다. 업체별 인증(GAP·친환경·이력추적·식품안전나라)은 자동 조회가 연동되지 않아 확인 불가이며, 지리적표시는 품목 기준 정보입니다."
};
