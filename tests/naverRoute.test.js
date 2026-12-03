import test from 'node:test';
import assert from 'node:assert/strict';
import { naverDrivingRoute } from '../server/naverDrivingRoute.js';
test('네이버 장소 좌표와 자동차 경로의 밀리초를 변환한다', async () => {
  const keys = { NAVER_SEARCH_CLIENT_ID:'search', NAVER_SEARCH_CLIENT_SECRET:'s', NAVER_MAPS_CLIENT_ID:'maps', NAVER_MAPS_CLIENT_SECRET:'m' };
  const route = await naverDrivingRoute('대구대', '동대구역', keys, async (url, options) => {
    const { headers } = options;
    const query = url.searchParams.get('query');
    if (query) {
      const request = new Request(url, options);
      assert.equal(request.method, 'GET');
      assert.equal(url.origin + url.pathname, 'https://naverapihub.apigw.ntruss.com/search/v1/local');
      assert.equal(url.searchParams.get('display'), '1');
      assert.ok(['대구대', '동대구역'].includes(query));
      assert.deepEqual(headers, {
        'X-NCP-APIGW-API-KEY-ID': 'search',
        'X-NCP-APIGW-API-KEY': 's'
      });
      return {ok:true,json:async()=>({items:[{title:'<b>'+query+'</b>',mapx:query==='대구대'?'1288000000':'1286000000',mapy:'358000000'}]})};
    }
    assert.equal(headers['x-ncp-apigw-api-key-id'], 'maps');
    assert.equal(url.searchParams.get('start'), '128.8,35.8');
    assert.equal(url.searchParams.get('goal'), '128.6,35.8');
    return {ok:true,json:async()=>({code:0,route:{traoptimal:[{summary:{distance:27000,duration:2400001}}]}})};
  });
  assert.deepEqual(route,{provider:'네이버 지도',origin:'대구대',destination:'동대구역',distanceMeters:27000,durationMinutes:41});
});
