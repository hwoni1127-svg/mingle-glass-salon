export const DEFAULT_CUSTOM_TAGS = {
  M: ['잘생김', '분위기 매력적', '대화 잘 통함', '취미 비슷', '차분함', '유머 감각'],
  F: ['예쁨', '분위기 매력적', '대화 잘 통함', '취미 비슷', '차분함', '웃는 인상'],
};

export const DEFAULT_TOPICS = [
  // LIGHT (가볍게)
  { id: 't-l1', event_id: null, category: 'LIGHT', question: '최근 한 달 안에 가장 잘 샀다고 느낀 소비는 무엇인가요?', is_active: true },
  { id: 't-l2', event_id: null, category: 'LIGHT', question: '주말에 아무 일정 없이 하루가 통째로 비면 무조건 하는 것은?', is_active: true },
  { id: 't-l3', event_id: null, category: 'LIGHT', question: '인생에서 가장 기억에 남는 맛집이나 최애 음식이 있다면?', is_active: true },
  { id: 't-l4', event_id: null, category: 'LIGHT', question: '아침형 인간 vs 저녁형 인간, 본인의 컨디션이 가장 좋은 시간대는?', is_active: true },
  { id: 't-l5', event_id: null, category: 'LIGHT', question: '요즘 퇴근 후 빠져있는 드라마, 유튜브, 혹은 책이 있나요?', is_active: true },
  { id: 't-l6', event_id: null, category: 'LIGHT', question: '커피파 vs 논커피파, 평소 카페에 가면 주로 시키는 메뉴는?', is_active: true },
  { id: 't-l7', event_id: null, category: 'LIGHT', question: '올해 안에 꼭 해보고 싶은 소소한 버킷리스트가 있다면?', is_active: true },
  { id: 't-l8', event_id: null, category: 'LIGHT', question: '주변 친구들이 나를 한 단어로 표현할 때 가장 많이 쓰는 말은?', is_active: true },
  { id: 't-l9', event_id: null, category: 'LIGHT', question: '계절 중에 가장 좋아하는 계절과 그 계절에 꼭 하는 루틴은?', is_active: true },
  { id: 't-l10', event_id: null, category: 'LIGHT', question: '갑자기 일주일 유급휴가가 생긴다면 어디로 떠나고 싶나요?', is_active: true },

  // LIFE (라이프)
  { id: 't-f1', event_id: null, category: 'LIFE', question: '여행 스타일은 꼼꼼한 계획형 vs 여유로운 즉흥형 중 어느 쪽인가요?', is_active: true },
  { id: 't-f2', event_id: null, category: 'LIFE', question: '퇴근 후 스트레스가 쌓였을 때 나만의 에너지 충전법은?', is_active: true },
  { id: 't-f3', event_id: null, category: 'LIFE', question: '휴양지 리조트 vs 도시 구경·맛집 탐방, 더 끌리는 여행은?', is_active: true },
  { id: 't-f4', event_id: null, category: 'LIFE', question: '일과 삶(워라밸)에서 요즘 본인이 가장 중요하게 생각하는 균형은?', is_active: true },
  { id: 't-f5', event_id: null, category: 'LIFE', question: '혼자만의 시간이 꼭 필요한 편인가요, 함께 어울릴 때 에너지가 나나요?', is_active: true },
  { id: 't-f6', event_id: null, category: 'LIFE', question: '최근 새로 배워보고 싶거나 도전 중인 취미가 있다면?', is_active: true },
  { id: 't-f7', event_id: null, category: 'LIFE', question: '금요일 밤 가장 이상적인 모습은? (와인바·운동·집에서 넷플릭스 등)', is_active: true },
  { id: 't-f8', event_id: null, category: 'LIFE', question: '돈을 쓸 때 아끼지 않는 분야와 의외로 절약하는 분야는?', is_active: true },
  { id: 't-f9', event_id: null, category: 'LIFE', question: '5년 뒤 내가 살고 싶은 동네나 라이프스타일을 그려본다면?', is_active: true },
  { id: 't-f10', event_id: null, category: 'LIFE', question: '운동이나 건강 관리를 위해 꾸준히 지키고 있는 습관이 있나요?', is_active: true },

  // LOVE (연애관)
  { id: 't-v1', event_id: null, category: 'LOVE', question: '연인과 꼭 잘 맞았으면 하는 딱 한 가지 가치관은 무엇인가요?', is_active: true },
  { id: 't-v2', event_id: null, category: 'LOVE', question: '연애할 때 이상적인 연락 빈도와 주간 데이트 횟수는 어느 정도인가요?', is_active: true },
  { id: 't-v3', event_id: null, category: 'LOVE', question: '갈등이 생겼을 때 바로 대화로 푸는 편인가요, 잠시 정리할 시간이 필요한가요?', is_active: true },
  { id: 't-v4', event_id: null, category: 'LOVE', question: '이성에게 가장 매력적으로 느끼는 의외의 포인트가 있다면?', is_active: true },
  { id: 't-v5', event_id: null, category: 'LOVE', question: '연애 초반에 가장 해보고 싶은 로맨틱하거나 소소한 데이트는?', is_active: true },
  { id: 't-v6', event_id: null, category: 'LOVE', question: '표현을 말로 자주 해주는 스타일 vs 행동으로 챙겨주는 스타일 중 본인은?', is_active: true },
  { id: 't-v7', event_id: null, category: 'LOVE', question: '취미가 비슷한 연인 vs 서로 새로운 세계를 알려주는 연인, 어느 쪽이 좋나요?', is_active: true },
  { id: 't-v8', event_id: null, category: 'LOVE', question: '연애하면서 상대에게 가장 고마웠거나 감동받았던 순간은?', is_active: true },
  { id: 't-v9', event_id: null, category: 'LOVE', question: '친구 같은 편안한 연애 vs 늘 설렘을 챙기는 연애, 본인이 추구하는 결은?', is_active: true },
  { id: 't-v10', event_id: null, category: 'LOVE', question: '첫인상과 대화했을 때의 느낌 중 호감이 결정되는 비율은 몇 대 몇인가요?', is_active: true },
];

export const SEED_PARTICIPANTS = [
  // 남성 12명 (A~D조 각 3명)
  { id: 'm-1', gender: 'M', number: 1, name: '민수', age: 32, job_category: 'IT 대기업', mbti: 'ENFJ', hobby: '러닝 · 스페셜티 커피', bio: '주말 아침 한강 러닝 후 브런치 먹는 걸 좋아해요', phone_last4: '1001', contact_type: 'KAKAO', contact_value: 'minsu_run32', group_no: 1 },
  { id: 'm-2', gender: 'M', number: 2, name: '도현', age: 34, job_category: '금융권', mbti: 'INTJ', hobby: '와인 · 테니스', bio: '차분하지만 친해지면 유머 코드가 잘 맞는 편입니다', phone_last4: '1002', contact_type: 'PHONE', contact_value: '010-4821-1002', group_no: 1 },
  { id: 'm-3', gender: 'M', number: 3, name: '서준', age: 30, job_category: '외국계 컨설팅', mbti: 'ENTP', hobby: '전시회 · 해외여행', bio: '새로운 동네 맛집 탐색하고 대화 나누는 걸 즐겨요', phone_last4: '1003', contact_type: 'INSTA', contact_value: '@seojun.archive', group_no: 1 },

  { id: 'm-4', gender: 'M', number: 4, name: '지훈', age: 33, job_category: '대기업 제조', mbti: 'ISFJ', hobby: '요리 · 캠핑', bio: '주말에 직접 파스타 만들어 먹는 소소한 취미가 있어요', phone_last4: '1004', contact_type: 'PHONE', contact_value: '010-7392-1004', group_no: 2 },
  { id: 'm-5', gender: 'M', number: 5, name: '현우', age: 31, job_category: '전문직(회계사)', mbti: 'ISTJ', hobby: '골프 · 재즈바', bio: '성실하고 편안한 분위기에서 깊은 대화 나누고 싶어요', phone_last4: '1005', contact_type: 'KAKAO', contact_value: 'hyunwoo_cpa', group_no: 2 },
  { id: 'm-6', gender: 'M', number: 6, name: '태윤', age: 29, job_category: 'IT 스타트업', mbti: 'ENFP', hobby: '클라이밍 · 필름카메라', bio: '밝은 에너지로 함께 즐거운 추억 만들 분 찾아요', phone_last4: '1006', contact_type: 'INSTA', contact_value: '@taeyoon.film', group_no: 2 },

  { id: 'm-7', gender: 'M', number: 7, name: '준영', age: 35, job_category: '공기업', mbti: 'INFJ', hobby: '독서 · 등산', bio: '다정하고 배려 깊은 연애를 지향합니다', phone_last4: '1007', contact_type: 'PHONE', contact_value: '010-5190-1007', group_no: 3 },
  { id: 'm-8', gender: 'M', number: 8, name: '우진', age: 32, job_category: 'IT 대기업', mbti: 'ESTJ', hobby: '웨이트 · 드라이브', bio: '계획적인 여행과 깔끔한 데이트를 좋아합니다', phone_last4: '1008', contact_type: 'KAKAO', contact_value: 'woojin_drive', group_no: 3 },
  { id: 'm-9', gender: 'M', number: 9, name: '시우', age: 30, job_category: '외국계 IT', mbti: 'ISFP', hobby: 'LP 수집 · 카페 투어', bio: '잔잔한 음악과 좋은 커피가 있는 공간을 좋아해요', phone_last4: '1009', contact_type: 'INSTA', contact_value: '@siwoo.vinyl', group_no: 3 },

  { id: 'm-10', gender: 'M', number: 10, name: '건우', age: 36, job_category: '전문직(변호사)', mbti: 'ENTJ', hobby: '위스키 · 미술관', bio: '서로의 일과 성장을 응원해 주는 관계를 꿈꿔요', phone_last4: '1010', contact_type: 'PHONE', contact_value: '010-8842-1010', group_no: 4 },
  { id: 'm-11', gender: 'M', number: 11, name: '재민', age: 31, job_category: '금융권', mbti: 'ESFJ', hobby: '수영 · 맛집 투어', bio: '잘 웃고 리액션이 좋다는 말을 자주 들어요', phone_last4: '1011', contact_type: 'KAKAO', contact_value: 'jaemin_swim', group_no: 4 },
  { id: 'm-12', gender: 'M', number: 12, name: '승현', age: 33, job_category: '대기업 전략', mbti: 'INTP', hobby: '보드게임 · 영화', bio: '대화가 잘 통하는 유쾌한 분과 인연이 닿길 바라요', phone_last4: '1012', contact_type: 'PHONE', contact_value: '010-6204-1012', group_no: 4 },

  // 여성 12명 (테이블 1~4 고정 각 3명)
  { id: 'f-1', gender: 'F', number: 1, name: '지수', age: 31, job_category: 'IT 대기업', mbti: 'ENFP', hobby: '러닝 · 내추럴 와인', bio: '주말마다 한강 뛰고 맛있는 브런치 먹으러 다녀요', phone_last4: '2001', contact_type: 'KAKAO', contact_value: 'jisoo_wine', group_no: 1 },
  { id: 'f-2', gender: 'F', number: 2, name: '서연', age: 29, job_category: '금융권', mbti: 'ISTJ', hobby: '전시회 · 에세이 독서', bio: '차분하고 진솔한 대화를 나누는 시간을 좋아해요', phone_last4: '2002', contact_type: 'PHONE', contact_value: '010-3142-2002', group_no: 1 },
  { id: 'f-3', gender: 'F', number: 3, name: '하은', age: 32, job_category: '외국계 소비재', mbti: 'ESFJ', hobby: '필라테스 · 베이킹', bio: '긍정적인 에너지로 함께 웃을 수 있는 분이 좋아요', phone_last4: '2003', contact_type: 'INSTA', contact_value: '@haeun.bakes', group_no: 1 },

  { id: 'f-4', gender: 'F', number: 4, name: '유진', age: 30, job_category: '대기업 마케팅', mbti: 'ENTP', hobby: '테니스 · 팝업 투어', bio: '재미있는 아이디어와 센스 있는 대화를 좋아해요', phone_last4: '2004', contact_type: 'INSTA', contact_value: '@yujin.daily', group_no: 2 },
  { id: 'f-5', gender: 'F', number: 5, name: '민지', age: 33, job_category: '공기업', mbti: 'ISFJ', hobby: '산책 · 홈카페', bio: '소소한 일상을 따뜻하게 공유할 수 있는 인연을 찾아요', phone_last4: '2005', contact_type: 'PHONE', contact_value: '010-9023-2005', group_no: 2 },
  { id: 'f-6', gender: 'F', number: 6, name: '수빈', age: 28, job_category: 'IT 스타트업', mbti: 'INFJ', hobby: '사진 · 독립서점', bio: '깊이 있는 취향 이야기를 나누면 금방 친해져요', phone_last4: '2006', contact_type: 'KAKAO', contact_value: 'subin_books', group_no: 2 },

  { id: 'f-7', gender: 'F', number: 7, name: '채원', age: 34, job_category: '전문직(약사)', mbti: 'ENFJ', hobby: '요가 · 국내여행', bio: '따뜻하고 안정감 있는 관계를 소중히 여깁니다', phone_last4: '2007', contact_type: 'PHONE', contact_value: '010-5571-2007', group_no: 3 },
  { id: 'f-8', gender: 'F', number: 8, name: '예린', age: 31, job_category: '외국계 금융', mbti: 'ESTJ', hobby: '골프 · 파인다이닝', bio: '자기 일에 열정적이고 매너 좋은 분께 끌려요', phone_last4: '2008', contact_type: 'KAKAO', contact_value: 'yerin_golf', group_no: 3 },
  { id: 'f-9', gender: 'F', number: 9, name: '다은', age: 29, job_category: '대기업 디자인', mbti: 'ISFP', hobby: '도예 · 미술관', bio: '예쁜 공간과 감성적인 음악을 함께 즐기고 싶어요', phone_last4: '2009', contact_type: 'INSTA', contact_value: '@daeun.ceramic', group_no: 3 },

  { id: 'f-10', gender: 'F', number: 10, name: '소연', age: 32, job_category: 'IT 대기업', mbti: 'INTJ', hobby: '수영 · 재테크 공부', bio: '똑 부러지지만 가까운 사람에겐 다정한 편이에요', phone_last4: '2010', contact_type: 'KAKAO', contact_value: 'soyeon_dev', group_no: 4 },
  { id: 'f-11', gender: 'F', number: 11, name: '지아', age: 30, job_category: '공기업', mbti: 'ESFP', hobby: '뮤지컬 · 맛집 탐방', bio: '맛있는 거 먹으면서 수다 떠는 게 제일 행복해요', phone_last4: '2011', contact_type: 'PHONE', contact_value: '010-4418-2011', group_no: 4 },
  { id: 'f-12', gender: 'F', number: 12, name: '나윤', age: 35, job_category: '전문직(변리사)', mbti: 'INFP', hobby: '클래식 · 여행', bio: '결이 비슷하고 편안한 웃음이 나는 분을 만나고 싶어요', phone_last4: '2012', contact_type: 'PHONE', contact_value: '010-7763-2012', group_no: 4 },
];
