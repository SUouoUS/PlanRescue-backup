export async function naverDrivingRoute(origin, destination, env, request = fetch) {
  const { NAVER_SEARCH_CLIENT_ID, NAVER_SEARCH_CLIENT_SECRET, NAVER_MAPS_CLIENT_ID, NAVER_MAPS_CLIENT_SECRET } = env;
  if (!NAVER_SEARCH_CLIENT_ID || !NAVER_SEARCH_CLIENT_SECRET || !NAVER_MAPS_CLIENT_ID || !NAVER_MAPS_CLIENT_SECRET)
    throw Error('서버에 네이버 지역 검색과 Maps Directions 5 인증 정보를 설정해 주세요.');

  async function lookup(endpoint, params, headers) {
    const url = new URL(endpoint);
    url.search = new URLSearchParams(params);
    const response = await request(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw Error('네이버 지도 조회에 실패했어요. (' + response.status + ')');
    return response.json();
  }

  async function place(query) {
    const data = await lookup('https://naverapihub.apigw.ntruss.com/search/v1/local', { query, display: 1 }, {
      'X-NCP-APIGW-API-KEY-ID': NAVER_SEARCH_CLIENT_ID,
      'X-NCP-APIGW-API-KEY': NAVER_SEARCH_CLIENT_SECRET
    });
    const hit = data.items?.[0];
    if (!hit?.mapx || !hit.mapy) throw Error(query + ' 위치를 찾지 못했어요.');
    return { name: hit.title.replace(/<\/?b>/gi, ''), coordinates: [Number(hit.mapx) / 1e7, Number(hit.mapy) / 1e7].join(',') };
  }

  const [from, to] = await Promise.all([place(origin), place(destination)]);
  const data = await lookup('https://maps.apigw.ntruss.com/map-direction/v1/driving', {
    start: from.coordinates, goal: to.coordinates, option: 'traoptimal'
  }, { 'x-ncp-apigw-api-key-id': NAVER_MAPS_CLIENT_ID, 'x-ncp-apigw-api-key': NAVER_MAPS_CLIENT_SECRET });
  const summary = data.route?.traoptimal?.[0]?.summary;
  if (data.code !== 0 || !(summary?.duration > 0) || !(summary.distance > 0))
    throw Error('두 장소 사이의 자동차 경로를 찾지 못했어요.');
  return { provider: '네이버 지도', origin: from.name, destination: to.name, distanceMeters: summary.distance,
    durationMinutes: Math.ceil(summary.duration / 60000) };
}
