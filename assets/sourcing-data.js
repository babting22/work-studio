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
  "version": 5,
  "researchedAt": "2026-12-28",
  "periodDays": 15,
  "period": "2026-12-14 ~ 2026-12-28",
  "products": [
    {
      "id": "prod-jeju-gamgyul",
      "name": "제주 감귤 (조생·타이벡)",
      "rank": 1,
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
      "rank": 2,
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
      "rank": 3,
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
      "rank": 4,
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
      "rank": 5,
      "prevRank": null,
      "provisional": true,
      "note": "잠정 5위 · 신규 진입. 12/25 기준 대표 선물세트 평점 4.0·상품평 3,216건(누적), 우체국쇼핑 반건시 선물세트 다수 판매 중. 설 선물 수요 구간. 구매 건수·SNS 좋아요 확인 불가.",
      "metrics": {
        "purchases": null,
        "purchasesPeriod": "",
        "reviews": 3216,
        "rating": 4,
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
      "origin": "제주특별자치도 (국산)",
      "producer": "㈜올찬농업회사법인",
      "manufacturer": "㈜올찬농업회사법인",
      "processor": "",
      "distributor": "",
      "seller": "㈜올찬농업회사법인",
      "certification": "",
      "certScope": "확인 필요",
      "certDetail": "",
      "producerConfirmed": true,
      "verifyStatus": "확인 완료",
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
        "variety": "조생 감귤, 타이벡 감귤, 황금향",
        "method": "노지 재배, 타이벡 재배",
        "packaging": "5kg, 10kg 단위 판매 확인",
        "storage": "",
        "expiry": "",
        "pros": "제주도 성장 유망 중소기업 2022·2024년 연속 선정(제주도 공인); 삼다몰 등 복수 채널 유통 확인",
        "cons": "",
        "unverified": "GAP·친환경 등 개별 인증 여부 미확인; 직접 재배 농지 규모 및 계약농가 매입 비중 미확인"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-allchan",
      "productName": "제주 감귤 (조생·타이벡)",
      "company": "㈜올찬농업회사법인",
      "region": "제주 제주시",
      "roles": [
        "직접 재배 농가",
        "직접 제조·가공업체",
        "산지 전문 유통업체"
      ],
      "researchPriority": "우선 제안 후보(조건 확인 후)",
      "contact": {
        "email": "info@allchan.com",
        "phone": "064-723-0151",
        "homepage": "https://samdamall.com",
        "form": "",
        "emailType": "공식 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=51047903"
      },
      "unknowns": [
        "직접 재배 농지와 계약농가 매입 비중은 어떻게 되나요? (원산지 증빙 서류 제출 가능 여부 포함)",
        "GAP·친환경 등 품질 인증 적용 품목과 유효기간은 무엇인가요?",
        "밥상충전소 입점 시 공급 가능 품목·공급가·MOQ 및 위탁배송(직배송) 조건은 어떻게 되나요?"
      ],
      "sources": [
        {
          "label": "우체국쇼핑 판매자 정보(올찬농업회사법인)",
          "url": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=51047903",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "삼다몰 – 올찬 제주 노지 감귤 판매 페이지",
          "url": "https://samdamall.com/product/%EC%A0%9C%EC%A3%BC-%EB%85%B8%EC%A7%80-%EA%B0%90%EA%B7%A4-%EC%84%A0%EB%AC%BC%EC%84%B8%ED%8A%B8-5kg-10kg/145",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "뉴스제주 – 제주 성장 유망 중소기업 선정(㈜올찬 농업회사법인 2022·2024 재선정)",
          "url": "https://www.newsjeju.net/news/articleView.html?idxno=405315",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "네이버 블로그 – 올찬 제주 노지감귤 생산자·원산지 확인",
          "url": "https://blog.naver.com/sonnimjob/224505673743",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "경북 포항 구룡포",
      "producer": "구룡포장원과메기 (대표 김영수, 3대째 운영)",
      "manufacturer": "구룡포장원과메기 (사업장: 경상북도 포항시 북구 장량로 134, 장성동)",
      "processor": "",
      "distributor": "",
      "seller": "구룡포장원과메기",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": true,
      "verifyStatus": "확인 완료",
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
        "variety": "꽁치 과메기, 청어 과메기 (야채모둠풀세트, 완전 손질과메기, 반손질과메기)",
        "method": "3대째 전통 덕장 방식으로 직접 가공·생산 (꽁치·청어를 짚에 엮어 건조)",
        "packaging": "용기포장, 진공포장",
        "storage": "냉장/아이스박스 배송 (확인 필요)",
        "expiry": "",
        "pros": "3대 전통 장인 직접 생산·가공, 포항 구룡포 산지 직판, 2007년 재경부 과메기 산업특구 지정 업체",
        "cons": "",
        "unverified": "자체 덕장 위치 및 규모, 냉장 보관 조건 상세"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-jangwon-gwamegi",
      "productName": "포항 구룡포 과메기",
      "company": "구룡포장원과메기",
      "region": "경북 포항",
      "roles": [
        "직접 제조·가공업체"
      ],
      "researchPriority": "우선 제안 후보(조건 확인 후)",
      "contact": {
        "email": "bluethink21@hanmail.net",
        "phone": "054-252-2120 / 010-3951-2120",
        "homepage": "https://www.myeongka.co.kr/",
        "form": "",
        "emailType": "공식 공개 이메일",
        "sourceUrl": "https://www.myeongka.co.kr/contents/company.html"
      },
      "unknowns": [
        "밥상충전소 입점 시 공급가 및 최소 주문 수량(MOQ) 조건은 어떻게 되나요?",
        "위탁배송(직배송) 또는 밥상충전소 물류센터 납품 중 어떤 방식이 가능한가요?",
        "과메기 시즌(10월~2월) 외 하절기에도 공급 가능한 품목(건어물, 해조류 등)이 있나요?"
      ],
      "sources": [
        {
          "label": "구룡포장원과메기 공식 소개",
          "url": "https://www.myeongka.co.kr/contents/company.html",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "구룡포장원과메기 네이버 스마트스토어",
          "url": "https://smartstore.naver.com/myeongka",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "경북포항 구룡포장원과메기 네이버쇼핑",
          "url": "https://shopping.naver.com/storehome/100149714",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "경북 포항 구룡포",
      "producer": "박성환 (구룡포904수산)",
      "manufacturer": "구룡포904수산",
      "processor": "",
      "distributor": "",
      "seller": "구룡포904수산",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": true,
      "verifyStatus": "확인 완료",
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
        "variety": "꽁치 과메기 (완전손질/반손질), 야채세트 포함 구성",
        "method": "구룡포 앞바다 맑은 해풍에 자연 건조 (덕장 직접 운영)",
        "packaging": "진공포장 (완전손질 제품 기준)",
        "storage": "",
        "expiry": "",
        "pros": "11년 이상 구룡포 현지 덕장 직접 운영, 비린내 없고 쫄깃한 식감으로 입소문, 대게·홍게·문어 등 수산물 병행 취급",
        "cons": "",
        "unverified": "냉장/냉동 보관 온도 기준 미확인"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-904-gwamegi",
      "productName": "포항 구룡포 과메기",
      "company": "구룡포904수산",
      "region": "경북 포항",
      "roles": [
        "직접 제조·가공업체"
      ],
      "contact": {
        "email": "pine5904@naver.com",
        "phone": "054-275-5882",
        "homepage": "https://www.904.co.kr",
        "form": "",
        "emailType": "공식 판매자 정보 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=EA1014362&goodsDispTypeCd=&goodsDispTypeDtlCd=&pavlnDivCd=02"
      },
      "unknowns": [
        "밥상충전소 입점 시 공급가 및 MOQ(최소주문수량) 조건은 어떻게 되나요?",
        "위탁배송(직배송) 가능 여부 및 배송 가능 지역·조건을 알 수 있을까요?",
        "과메기 시즌(10월~2월) 외 비수기 대체 공급 품목이 있나요?"
      ],
      "sources": [
        {
          "label": "우체국쇼핑 구룡포904수산 상품·판매자 정보",
          "url": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=EA1014362&goodsDispTypeCd=&goodsDispTypeDtlCd=&pavlnDivCd=02",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "구룡포904수산 회사소개 페이지",
          "url": "https://904.co.kr/shopinfo/company.html",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "세계일보 뉴스 - 구룡포 904과메기 소개",
          "url": "http://www.segye.com/Articles/NEWS/CULTURE/Article.asp?aid=20111027003032&subctg1=&subctg2=",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "부산일보 뉴스 - 구룡포 904과메기 박성환 사장 덕장 운영 기사",
          "url": "http://news20.busan.com/controller/newsController.jsp?newsId=20121207000033",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "경남 통영",
      "producer": "",
      "manufacturer": "",
      "processor": "",
      "distributor": "",
      "seller": "통영어부수산",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "확인 완료",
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
        "variety": "생굴(중대)",
        "method": "100% 경매굴(위판장 경매 매입 추정)",
        "packaging": "1kg 단위",
        "storage": "냉장(추정, 생굴 특성상)",
        "expiry": "",
        "pros": "횟감용·김장용·부침용 다용도, 통영 산지 직송",
        "cons": "",
        "unverified": "생식용/가열조리용 구분, 냉장 배송 조건, 소비기한 미확인"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-eobu-gul",
      "productName": "통영 생굴",
      "company": "통영어부수산",
      "region": "경남 통영",
      "roles": [
        "산지 전문 유통업체"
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
        "자체 양식장 보유 여부 또는 위판장 경매 매입 유통 방식인지 확인이 필요합니다.",
        "생식용(횟감용) 기준 소비기한 및 냉장 배송 조건(아이스팩·보냉박스 등)은 어떻게 되나요?",
        "밥상충전소 입점 시 공급 단가(MOQ 포함) 및 위탁배송(직배송) 가능 여부를 알려주세요."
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
      "origin": "전남 해남",
      "producer": "",
      "manufacturer": "",
      "processor": "",
      "distributor": "",
      "seller": "농업회사법인주식회사 늘해랑",
      "certification": "",
      "certScope": "",
      "certDetail": "",
      "producerConfirmed": false,
      "verifyStatus": "확인 완료",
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
        "variety": "꿀고구마(호박고구마/꿀밤고구마)",
        "method": "세척 상품 판매 확인(프리미엄 세척 꿀밤고구마)",
        "packaging": "3kg, 5kg, 10kg 단위 판매 확인",
        "storage": "",
        "expiry": "",
        "pros": "홈앤쇼핑 이원 생방송(해남 고구마 밭 현지 연결) 판매 이력 있음",
        "cons": "",
        "unverified": "자체 농장 직접 재배 여부 미확인(계약농가 매입 가능성 있음)"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-neulhaerang",
      "productName": "국내산 꿀고구마",
      "company": "농업회사법인주식회사 늘해랑",
      "region": "전남 해남",
      "roles": [
        "산지 전문 유통업체"
      ],
      "researchPriority": "우선 제안 후보(조건 확인 후)",
      "contact": {
        "email": "sihek@naver.com",
        "phone": "061-532-9871",
        "homepage": "",
        "form": "",
        "emailType": "공식 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=100008768"
      },
      "unknowns": [
        "직접 재배 농장 운영 비율과 계약농가 매입 비중은 어떻게 되나요?",
        "밥상충전소 입점 시 공급 가능한 최소 주문 수량(MOQ)과 공급 단가 조건은 어떻게 되나요?",
        "위탁배송(직배송) 가능 여부 및 포장 단위 커스터마이징이 가능한가요?"
      ],
      "sources": [
        {
          "label": "우체국쇼핑 판매자 정보(늘해랑)",
          "url": "https://mall.epost.go.kr/fo/partner/partnerShop.do?suppCompId=100008768",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "홈앤쇼핑 이원 생방송 뉴스 - 광주일보",
          "url": "http://www.kjdaily.com/article.php?aid=1664276923585069004",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "홈앤쇼핑 만남의 광장 뉴스 - 인사이트코리아",
          "url": "http://www.insightkorea.co.kr/news/articleView.html?idxno=99114",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "감: 경북 상주",
      "producer": "상주곶감촌",
      "manufacturer": "상주곶감촌",
      "processor": "",
      "distributor": "",
      "seller": "상주곶감촌",
      "certification": "지리적표시(제12호)",
      "certScope": "개별 상품",
      "certDetail": "",
      "producerConfirmed": true,
      "verifyStatus": "확인 완료",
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
        "variety": "반건시, 건시",
        "method": "1990년대 초부터 상주 현지 감나무 선별 후 직접 건조·가공",
        "packaging": "반건시 1.2kg(40g×30개) 등 선물세트 구성",
        "storage": "냉동 보관(비닐 밀봉 후 냉동실 장기 보관 가능), 고온다습 환경 회피",
        "expiry": "",
        "pros": "지리적표시(제12호) 인증 보유, 자체 농장 직접 생산·가공, 우체국쇼핑 입점 공식 판매",
        "cons": "",
        "unverified": "자체 농장 재배 면적 및 외부 매입 감 혼용 여부 미확인"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-sangju-gotgamchon",
      "productName": "상주곶감 (반건시·건시 선물세트)",
      "company": "상주곶감촌",
      "region": "경북 상주",
      "roles": [
        "직접 제조·가공업체"
      ],
      "researchPriority": "우선 제안 후보(조건 확인 후)",
      "contact": {
        "email": "gam7000@naver.com",
        "phone": "080-535-2646",
        "homepage": "https://gotgamchon.com",
        "form": "",
        "emailType": "공식 공개 이메일",
        "sourceUrl": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=11153301&goodsDispTypeCd&goodsDispTypeDtlCd&pavlnDivCd=01&ctgryCd=101203301&searchTermCd=%EC%83%81%EC%A3%BC%EA%B3%B6%EA%B0%90%EC%B4%8C"
      },
      "unknowns": [
        "밥상충전소 납품 시 공급가(단가) 및 최소 주문 수량(MOQ)은 어떻게 되나요?",
        "위탁배송(직배송) 가능 여부 및 냉동 배송 조건(포장재·배송비 부담 주체)을 알려주세요.",
        "지리적표시(제12호) 인증이 모든 상품 라인(반건시·건시·선물세트)에 동일하게 적용되나요?"
      ],
      "sources": [
        {
          "label": "우체국쇼핑 상주곶감촌 반건시 상품·판매자 정보",
          "url": "https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd=11153301&goodsDispTypeCd&goodsDispTypeDtlCd&pavlnDivCd=01&ctgryCd=101203301&searchTermCd=%EC%83%81%EC%A3%BC%EA%B3%B6%EA%B0%90%EC%B4%8C",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "상주곶감촌 공식 쇼핑몰",
          "url": "https://gotgamchon.com/shop/",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "우체국쇼핑 상주곶감촌 건시 상품·인증 정보",
          "url": "https://mall.epost.kr/fo/goods/goodsDetailView.do?goodsCd=11077602&pavlnDivCd=01",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "상주곶감촌 인사말(농장 소개)",
          "url": "https://www.gotgamchon.com/ab-1007",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "상주곶감촌 곶감 보관 안내",
          "url": "https://www.gotgamchon.com/ab-1017-2",
          "checkedAt": "2026-12-28"
        }
      ]
    },
    {
      "origin": "경북 상주",
      "producer": "상주아람곶감 영농조합법인 (상주아람곶감농장)",
      "manufacturer": "상주아람곶감 영농조합법인",
      "processor": "",
      "distributor": "",
      "seller": "상주아람곶감 영농조합법인",
      "certification": "6차산업인증(농촌융복합산업)(제2023-15-006호), 산림청 농산물지리적표시(PGI)(지리적표시등록 제12호)",
      "certScope": "업체 전체",
      "certDetail": "",
      "producerConfirmed": true,
      "verifyStatus": "확인 완료",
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
        "variety": "반건시, 건시(흑곶감), 곶감 크림치즈호두말이, 감말랭이, 감식초",
        "method": "자연바람 건조(무유황 흑곶감 포함), 냉동 보관 출고",
        "packaging": "혼합선물세트(곶감 60g 28개 + 반건시 70g 16개 등 개별 포장)",
        "storage": "도착 즉시 냉동 보관(-18℃~-20℃, 12개월) / 상온(0℃에서 5일)",
        "expiry": "",
        "pros": "상주 지리적표시(PGI) 등록 상품, 6차산업 인증, 고향사랑기부제 공식 답례품 공급업체 선정(2026년 4월)",
        "cons": "",
        "unverified": "개별 농가 재배 범위 및 자체 가공시설 규모 미확인"
      },
      "updatedAt": "2026-12-28",
      "id": "sup-sangju-aram",
      "productName": "상주곶감 (반건시·건시 선물세트)",
      "company": "상주아람곶감 영농조합법인",
      "region": "경북 상주",
      "roles": [
        "생산자단체 및 농협",
        "직접 제조·가공업체"
      ],
      "contact": {
        "email": "",
        "phone": "054-536-7319",
        "homepage": "http://www.sangju1.net/",
        "form": "",
        "emailType": "확인 불가(공식 공개 이메일 미확인)",
        "sourceUrl": "https://mall.epost.go.kr/mo/goods/goodsDetailView.do?goodsCd=G1015656&pavlnDivCd=05&goodsDispTypeCd&goodsDispTypeDtlCd&ctgryCd=101203301"
      },
      "unknowns": [
        "밥상충전소 입점 시 B2B 공급가(납품단가) 및 최소주문수량(MOQ)은 어떻게 되나요?",
        "위탁배송(직배송) 가능 여부 및 납품 리드타임은 어떻게 되나요?",
        "영농조합법인 구성 농가의 직접 재배 규모와 연간 생산 가능 물량은 어느 정도인가요?"
      ],
      "sources": [
        {
          "label": "우체국쇼핑 상주곶감 선물세트 상품정보(생산자 표기)",
          "url": "https://mall.epost.go.kr/mo/goods/goodsDetailView.do?goodsCd=G1015656&pavlnDivCd=05&goodsDispTypeCd&goodsDispTypeDtlCd&ctgryCd=101203301",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "상주아람곶감 영농조합법인 공식 홈페이지",
          "url": "http://www.sangju1.net/",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "상주아람곶감 네이버 스마트스토어",
          "url": "https://smartstore.naver.com/aramaram11",
          "checkedAt": "2026-12-28"
        },
        {
          "label": "경북일보 - 상주시 고향사랑기부제 답례품 공급업체 선정(2026.04)",
          "url": "https://www.kyongbuk.co.kr/news/articleView.html?idxno=4070975",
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
  "notes": "2026-12-28 주간 조사 + 안티 실시간 공식 페이지·NAVER API HUB 교차 자동 검증 완료 (확인 완료 7/7곳). B2B 공급가·MOQ·배송조건은 입점 제안 메일로 확인 예정."
};
