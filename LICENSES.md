# 자료와 사용 조건

| 무엇 | 출처와 알림 문구 | 조건 | 어디에 |
|---|---|---|---|
| 코드 | **코드의 사용 조건은 아직 정하지 않았습니다.** LICENSE 파일이 들어오기 전에는 보기만 하고, 쓰려면 먼저 물어봐 주세요. | 정하지 않음 | `*.js` |
| 건물 윤곽, 길, 계단, 녹지 | [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). 여기서 나온 자료를 고쳐 나누면 같은 조건을 따른다 | `ref/campus.json`, `ref/buildings.json` |
| 건물 높이, 층수, 캠퍼스 밖 건물 | 국토교통부 GIS건물통합정보 `AL_D010_27_20260409` | CC BY(출처 표시) | `ref/campus.json` |
| 지형의 바탕 | produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30. | [Copernicus DEM 사용 조건](https://dataspace.copernicus.eu) | `ref/height.json` |
| 재질과 나무껍질의 사진 | [Poly Haven](https://polyhaven.com) | [CC0](https://polyhaven.com/license) | `public/materials/`, `public/trees/*.webp`, `public/sky/` |
| 구운 구역 | 코드가 위의 자료로 만든 것: © OpenStreetMap contributors, 국토교통부 GIS건물통합정보, produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30. | 자료마다 위의 조건(ODbL 1.0, CC BY, Copernicus DEM)이 그대로 따른다 | `public/zones/` |
| 나무, 꽃과 잎의 그림, 소리, 광장의 구운 빛 | 이 저장소의 코드가 만든 것 | 코드와 같다 | `public/trees/*.bin`, `public/trees/*.png`, `public/lightmaps/`, `sound/` |
| three.js, SunCalc, 그 밖의 라이브러리 | 저마다의 저자 | MIT, BSD, ISC. 사이트에 들어가는 것의 전문은 `npm run build`가 `dist/licenses.txt`에 적는다. 나머지는 `node_modules`의 LICENSE 참고 | `package.json` |

**글꼴**: 글꼴 파일은 들어 있지 않다. 화면의 글자와 건물 간판은 보는 사람의 컴퓨터에 있는 글꼴(system-ui, Arial, sans-serif)로 그려진다.

**학교의 이름과 문양**: 경북대학교의 이름, 문양, 건물 이름은 경북대학교의 것이다. 문양은 등록 상표이고 이 저장소의 사용 조건에 들어가지 않는다. 간판과 난간의 문양은 있는 모습을 보이려고 코드로 다시 그린 것이다. 이 저장소는 경북대학교가 만들거나 확인한 자료가 아니다. 다른 상호와 간판도 저마다 주인이 있다.

**사이트**에는 자료의 출처(`sources.txt`)와 라이브러리의 사용 조건(`licenses.txt`)이 함께 올라가고, 화면 아래 구석에서 열 수 있다.
