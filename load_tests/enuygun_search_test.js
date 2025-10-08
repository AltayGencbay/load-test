import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE_URL = 'https://www.enuygun.com';
const DEPARTURE_DATE = '2024-09-15';
const RETURN_DATE = '2024-09-20';

const searchResponseTrend = new Trend('search_response_time', true);

const browserHeaders = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
  Referer: 'https://www.enuygun.com/',
  'Upgrade-Insecure-Requests': '1',
};

export const options = {
  scenarios: {
    enuygun_search: {
      executor: 'constant-vus',
      vus: 1,
      duration: '30s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<1500'],
    http_req_failed: ['rate<0.01'],
    search_response_time: ['p(95)<1500'],
  },
  summaryTrendStats: ['avg', 'min', 'max', 'p(95)'],
};

const searchQueryParams = [
  `gidis=${DEPARTURE_DATE}`,
  `donus=${RETURN_DATE}`,
  'yetiskin=1',
  'cocuk=0',
  'bebek=0',
  'sinif=Ekonomi',
  'from=home',
  'gidis5N=0',
];

export default function () {
  const homepageResponse = http.get(`${BASE_URL}/`, {
    tags: { name: 'Homepage' },
    headers: browserHeaders,
  });

  check(homepageResponse, {
    'homepage status is 200': (r) => r.status === 200,
  });

  sleep(1);

  const searchUrl = `${BASE_URL}/ucak-bileti/istanbul-ankara/?${searchQueryParams.join('&')}`;
  const searchPageResponse = http.get(searchUrl, {
    tags: { name: 'FlightSearchPage' },
    headers: browserHeaders,
    redirects: 0,
  });

  let buildId = null;
  if (searchPageResponse.body) {
    const nextDataMatch = searchPageResponse.body.match(
      /<script id="__NEXT_DATA__" type="application\/json">([^<]+)<\/script>/,
    );
    if (nextDataMatch && nextDataMatch[1]) {
      try {
        const nextData = JSON.parse(nextDataMatch[1]);
        buildId = nextData?.buildId ?? null;
      } catch (error) {
        console.error(`Failed to parse __NEXT_DATA__: ${error}`);
      }
    }
    if (!buildId) {
      const buildIdMatch = searchPageResponse.body.match(/\\"buildId\\":\\"([^"]+)\\"/);
      buildId = buildIdMatch ? buildIdMatch[1] : null;
    }
  }

  check(searchPageResponse, {
    'search page responded successfully': (r) => r.status >= 200 && r.status < 400,
    'search page yielded buildId': () => Boolean(buildId),
  });

  if (!buildId) {
    const snippet = searchPageResponse.body
      ? searchPageResponse.body.slice(0, 200).replace(/\s+/g, ' ')
      : 'no-body';
    console.error(`Failed to derive buildId for Next.js data fetch. Snippet: ${snippet}`);
    return;
  }

  const jsonSearchUrl = `${BASE_URL}/ucak-bileti/_next/data/${buildId}/tr-tr/ucak-bileti/istanbul-ankara.json?${searchQueryParams.join('&')}`;
  const searchDataResponse = http.get(jsonSearchUrl, {
    tags: { name: 'FlightSearchData' },
    headers: {
      ...browserHeaders,
      Accept: 'application/json, text/plain, */*',
    },
  });

  check(searchDataResponse, {
    'search data status is 200': (r) => r.status === 200,
    'search data includes route slug': (r) =>
      r.body && r.body.includes('istanbul-ankara'),
    'search data contains pageProps': (r) => r.body && r.body.includes('"pageProps"'),
  });

  searchResponseTrend.add(searchDataResponse.timings.duration);

  sleep(1);
}

export function handleSummary(data) {
  const summaryPath = 'load_tests/reports/enuygun_search_summary.json';

  const trend = data.metrics.search_response_time;
  const failed = data.metrics.http_req_failed;

  const summaryData = {
    timestamp: new Date().toISOString(),
    metrics: {
      iterations: data.metrics.iterations?.values?.count || 0,
      http_reqs: data.metrics.http_reqs?.values?.count || 0,
      http_req_failed_rate: failed ? failed.values.rate : 0,
      http_req_duration: data.metrics.http_req_duration?.values || {},
      search_response_time: trend ? trend.values : {},
    },
    thresholds: data.root_group.thresholds,
  };

  const avg = trend?.values?.avg ? trend.values.avg.toFixed(2) : 'n/a';
  const p95 = trend?.values['p(95)'] ? trend.values['p(95)'].toFixed(2) : 'n/a';
  const errorRate = failed ? (failed.values.rate * 100).toFixed(2) : '0.00';

  const summaryText = `
Enuygun flight search load test results
---------------------------------------
Average search response time: ${avg} ms
95th percentile search response time: ${p95} ms
HTTP error rate: ${errorRate} %
`;

  return {
    stdout: summaryText,
    [summaryPath]: JSON.stringify(summaryData, null, 2),
  };
}
