# Bigha sizes in India

A bigha has no national size. It changes by state, and often by district. The app keeps the sizes below in the `bigha_sizes` table and converts every field to acres.

`acres = bigha × square feet per bigha ÷ 43,560`

**Check locally before billing.** These are starting values from research done in December 2026. The owner can type a different factor for any district.

| Label | Meaning |
|---|---|
| Official | Read on a government page |
| Common | Repeated by several sources, but no government page was read |
| Disputed | Sources disagree, or only one source was found |

| State | Area | Sq ft | Acres | Label | Notes |
|---|---|---:|---:|---|---|
| Assam | Whole state | 14,400 | 0.3306 | Common | 5 katha of 2,880 sq ft [Source](https://en.wikipedia.org/wiki/Bigha) |
| Bihar | Patna and most districts | 27,225 | 0.625 | Common | 20 katha of 1,361.25 sq ft. The katha changes by district. [Source](https://en.wikipedia.org/wiki/Bigha) |
| Bihar | Muzaffarpur | 38,020 | 0.8728 | Disputed | 20 katha of 1,901 sq ft. Another site gives 30,000 sq ft. [Source](https://en.wikipedia.org/wiki/Bigha) |
| Bihar | West Champaran | 65,340 | 1.5 | Disputed | 20 katha of 3,267 sq ft. Only one source. [Source](https://en.wikipedia.org/wiki/Bigha) |
| Gujarat | Saurashtra | 17,424 | 0.4 | Common | 16 guntha of 1,089 sq ft. Called vigha. [Source](https://gujaratlandexpert.com/en/land-unit-converter/vigha-to-square-metre) |
| Gujarat | Bharuch | 21,780 | 0.5 | Disputed | 20 guntha. Only one source for this area. [Source](https://gujaratlandexpert.com/en/land-unit-converter/vigha-to-square-metre) |
| Gujarat | Vadodara | 26,136 | 0.6 | Disputed | 24 guntha. Another source gives about 23.5. [Source](https://gujaratlandexpert.com/en/land-unit-converter/vigha-to-square-metre) |
| Gujarat | Ahmedabad, Gandhinagar and Mehsana | 25,896.42 | 0.5945 | Disputed | 23.78 guntha. Other sites give 20 guntha. [Source](https://gujaratlandexpert.com/en/land-unit-converter/vigha-to-square-metre) |
| Haryana | Whole state, older records | 9,075 | 0.2083 | Official | 4 bigha 16 biswa = 1 acre before consolidation. Newer records use kanal and marla. [Source](https://web.archive.org/web/20180418162328/http://jamabandi.nic.in/Land%20Records/Units.aspx) |
| Himachal Pradesh | Whole state | 8,712 | 0.2 | Common | 5 bigha = 1 acre [Source](https://en.wikipedia.org/wiki/Bigha) |
| Jharkhand | Whole state | 27,225 | 0.625 | Common | Same as Patna. One source gives 27,211 sq ft. [Source](https://en.wikipedia.org/wiki/Bigha) |
| Madhya Pradesh | Malwa: Indore, Ujjain, Dewas and nearby | 27,225 | 0.625 | Common | Studies of Malwa farmers use about 1/4 hectare. Exact size to confirm locally. [Source](https://escholarship.org/uc/item/2k8553kq) |
| Madhya Pradesh | Other areas | 12,000 | 0.2755 | Disputed | 20 katha of 600 sq ft. Other sources give 27,225 sq ft. [Source](https://en.wikipedia.org/wiki/Bigha) |
| Punjab | 4 kanal bigha | 21,780 | 0.5 | Disputed | 2 bigha = 1 acre. Other sources give about 9,075 sq ft. [Source](https://en.wikipedia.org/wiki/Bigha) |
| Punjab | Small bigha | 9,075 | 0.2083 | Disputed | Banks give 9,070 to 9,090 sq ft. [Source](https://www.kotak.bank.in/en/stories-in-focus/loans/home-loan/understanding-bigha-in-india-convert-to-square-feet-acres-and-hectares.html) |
| Rajasthan | Pucca bigha, used in records | 27,225 | 0.625 | Common | 165 ft x 165 ft [Source](https://en.wikipedia.org/wiki/Bigha) |
| Rajasthan | Kachha bigha, used informally | 17,424 | 0.4 | Common | 132 ft x 132 ft [Source](https://en.wikipedia.org/wiki/Bigha) |
| Uttar Pradesh | Eastern UP and Lucknow, pucca bigha | 27,225 | 0.625 | Common | 20 biswa of 1,361.25 sq ft [Source](https://en.wikipedia.org/wiki/Bigha) |
| Uttar Pradesh | Western UP, kachha bigha | 6,806.25 | 0.1562 | Common | 5 biswa. Some western districts use 9,075 sq ft. [Source](https://en.wikipedia.org/wiki/Bigha) |
| Uttar Pradesh | Etawah | 9,072 | 0.2083 | Official | 1,008 sq yards [Source](https://web.archive.org/web/20110629180401/http://etawah.nic.in/bhulekh/land_glossary.htm) |
| Uttarakhand | Hills | 6,806.25 | 0.1562 | Common | Nali is also used: 1 nali = 2,160 sq ft [Source](https://en.wikipedia.org/wiki/Bigha) |
| Uttarakhand | Plains | 17,424 | 0.4 | Disputed | Other sources give 12,000 or 27,000 sq ft. [Source](https://en.wikipedia.org/wiki/Bigha) |
| West Bengal | Whole state | 14,400 | 0.3306 | Common | 20 katha of 720 sq ft [Source](https://en.wikipedia.org/wiki/Bigha) |

## What is not covered

- States that are not listed had no usable bigha figure in this research. Save those fields in acres.
- Delhi and Tripura may use bigha locally, but no reliable figure was found.
- Kanal, guntha, katha, nali and cent cannot be entered yet. The form accepts bigha and acres.
- The Malwa value matters most to Dharti. The study's file could not be opened, so its figure comes from a search summary. Ask a patwari in Indore, Dewas and Ujjain to confirm it.

[API](API_CONTRACT.md) · [Data rules](LLD.md)
