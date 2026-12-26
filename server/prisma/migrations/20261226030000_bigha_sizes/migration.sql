-- CreateEnum
CREATE TYPE "Reliability" AS ENUM ('OFFICIAL', 'COMMON', 'DISPUTED');

-- DropIndex
DROP INDEX "districts_name_key";

-- AlterTable
ALTER TABLE "districts" ADD COLUMN     "bigha_size_id" INTEGER,
ADD COLUMN     "state" TEXT NOT NULL DEFAULT 'Madhya Pradesh',
ALTER COLUMN "acres_per_bigha" SET DATA TYPE DECIMAL(10,6);

-- AlterTable
ALTER TABLE "fields" ALTER COLUMN "acres_per_unit" SET DATA TYPE DECIMAL(10,6);

-- CreateTable
CREATE TABLE "bigha_sizes" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "square_feet" DECIMAL(10,2) NOT NULL,
    "acres_per_bigha" DECIMAL(10,6) NOT NULL,
    "reliability" "Reliability" NOT NULL,
    "note" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,

    CONSTRAINT "bigha_sizes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bigha_sizes_code_key" ON "bigha_sizes"("code");

-- CreateIndex
CREATE INDEX "bigha_sizes_state_idx" ON "bigha_sizes"("state");

-- CreateIndex
CREATE INDEX "districts_bigha_size_id_idx" ON "districts"("bigha_size_id");

-- CreateIndex
CREATE UNIQUE INDEX "districts_state_name_key" ON "districts"("state", "name");

-- AddForeignKey
ALTER TABLE "districts" ADD CONSTRAINT "districts_bigha_size_id_fkey" FOREIGN KEY ("bigha_size_id") REFERENCES "bigha_sizes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Dharti works in Madhya Pradesh, so districts saved before this change belong there
ALTER TABLE "districts" ALTER COLUMN "state" DROP DEFAULT;

ALTER TABLE "bigha_sizes" ADD CONSTRAINT "bigha_sizes_positive" CHECK ("square_feet" > 0 AND "acres_per_bigha" > 0);

-- Researched sizes. 1 acre = 43,560 square feet.
INSERT INTO "bigha_sizes" ("code", "state", "area", "square_feet", "acres_per_bigha", "reliability", "note", "source_url") VALUES
  ('assam', 'Assam', 'Whole state', 14400, ROUND(14400 / 43560.0, 6), 'COMMON', '5 katha of 2,880 sq ft', 'https://en.wikipedia.org/wiki/Bigha'),
  ('bihar-patna', 'Bihar', 'Patna and most districts', 27225, ROUND(27225 / 43560.0, 6), 'COMMON', '20 katha of 1,361.25 sq ft. The katha changes by district.', 'https://en.wikipedia.org/wiki/Bigha'),
  ('bihar-muzaffarpur', 'Bihar', 'Muzaffarpur', 38020, ROUND(38020 / 43560.0, 6), 'DISPUTED', '20 katha of 1,901 sq ft. Another site gives 30,000 sq ft.', 'https://en.wikipedia.org/wiki/Bigha'),
  ('bihar-west-champaran', 'Bihar', 'West Champaran', 65340, ROUND(65340 / 43560.0, 6), 'DISPUTED', '20 katha of 3,267 sq ft. Only one source.', 'https://en.wikipedia.org/wiki/Bigha'),
  ('gujarat-saurashtra', 'Gujarat', 'Saurashtra', 17424, ROUND(17424 / 43560.0, 6), 'COMMON', '16 guntha of 1,089 sq ft. Called vigha.', 'https://gujaratlandexpert.com/en/land-unit-converter/vigha-to-square-metre'),
  ('gujarat-bharuch', 'Gujarat', 'Bharuch', 21780, ROUND(21780 / 43560.0, 6), 'DISPUTED', '20 guntha. Only one source for this area.', 'https://gujaratlandexpert.com/en/land-unit-converter/vigha-to-square-metre'),
  ('gujarat-vadodara', 'Gujarat', 'Vadodara', 26136, ROUND(26136 / 43560.0, 6), 'DISPUTED', '24 guntha. Another source gives about 23.5.', 'https://gujaratlandexpert.com/en/land-unit-converter/vigha-to-square-metre'),
  ('gujarat-ahmedabad', 'Gujarat', 'Ahmedabad, Gandhinagar and Mehsana', 25896.42, ROUND(25896.42 / 43560.0, 6), 'DISPUTED', '23.78 guntha. Other sites give 20 guntha.', 'https://gujaratlandexpert.com/en/land-unit-converter/vigha-to-square-metre'),
  ('haryana', 'Haryana', 'Whole state, older records', 9075, ROUND(9075 / 43560.0, 6), 'OFFICIAL', '4 bigha 16 biswa = 1 acre before consolidation. Newer records use kanal and marla.', 'https://web.archive.org/web/20180418162328/http://jamabandi.nic.in/Land%20Records/Units.aspx'),
  ('himachal', 'Himachal Pradesh', 'Whole state', 8712, ROUND(8712 / 43560.0, 6), 'COMMON', '5 bigha = 1 acre', 'https://en.wikipedia.org/wiki/Bigha'),
  ('jharkhand', 'Jharkhand', 'Whole state', 27225, ROUND(27225 / 43560.0, 6), 'COMMON', 'Same as Patna. One source gives 27,211 sq ft.', 'https://en.wikipedia.org/wiki/Bigha'),
  ('mp-malwa', 'Madhya Pradesh', 'Malwa: Indore, Ujjain, Dewas and nearby', 27225, ROUND(27225 / 43560.0, 6), 'COMMON', 'Studies of Malwa farmers use about 1/4 hectare. Exact size to confirm locally.', 'https://escholarship.org/uc/item/2k8553kq'),
  ('mp-other', 'Madhya Pradesh', 'Other areas', 12000, ROUND(12000 / 43560.0, 6), 'DISPUTED', '20 katha of 600 sq ft. Other sources give 27,225 sq ft.', 'https://en.wikipedia.org/wiki/Bigha'),
  ('punjab-large', 'Punjab', '4 kanal bigha', 21780, ROUND(21780 / 43560.0, 6), 'DISPUTED', '2 bigha = 1 acre. Other sources give about 9,075 sq ft.', 'https://en.wikipedia.org/wiki/Bigha'),
  ('punjab-small', 'Punjab', 'Small bigha', 9075, ROUND(9075 / 43560.0, 6), 'DISPUTED', 'Banks give 9,070 to 9,090 sq ft.', 'https://www.kotak.bank.in/en/stories-in-focus/loans/home-loan/understanding-bigha-in-india-convert-to-square-feet-acres-and-hectares.html'),
  ('rajasthan-pucca', 'Rajasthan', 'Pucca bigha, used in records', 27225, ROUND(27225 / 43560.0, 6), 'COMMON', '165 ft x 165 ft', 'https://en.wikipedia.org/wiki/Bigha'),
  ('rajasthan-kachha', 'Rajasthan', 'Kachha bigha, used informally', 17424, ROUND(17424 / 43560.0, 6), 'COMMON', '132 ft x 132 ft', 'https://en.wikipedia.org/wiki/Bigha'),
  ('up-east', 'Uttar Pradesh', 'Eastern UP and Lucknow, pucca bigha', 27225, ROUND(27225 / 43560.0, 6), 'COMMON', '20 biswa of 1,361.25 sq ft', 'https://en.wikipedia.org/wiki/Bigha'),
  ('up-west', 'Uttar Pradesh', 'Western UP, kachha bigha', 6806.25, ROUND(6806.25 / 43560.0, 6), 'COMMON', '5 biswa. Some western districts use 9,075 sq ft.', 'https://en.wikipedia.org/wiki/Bigha'),
  ('up-etawah', 'Uttar Pradesh', 'Etawah', 9072, ROUND(9072 / 43560.0, 6), 'OFFICIAL', '1,008 sq yards', 'https://web.archive.org/web/20110629180401/http://etawah.nic.in/bhulekh/land_glossary.htm'),
  ('uttarakhand-hills', 'Uttarakhand', 'Hills', 6806.25, ROUND(6806.25 / 43560.0, 6), 'COMMON', 'Nali is also used: 1 nali = 2,160 sq ft', 'https://en.wikipedia.org/wiki/Bigha'),
  ('uttarakhand-plains', 'Uttarakhand', 'Plains', 17424, ROUND(17424 / 43560.0, 6), 'DISPUTED', 'Other sources give 12,000 or 27,000 sq ft.', 'https://en.wikipedia.org/wiki/Bigha'),
  ('west-bengal', 'West Bengal', 'Whole state', 14400, ROUND(14400 / 43560.0, 6), 'COMMON', '20 katha of 720 sq ft', 'https://en.wikipedia.org/wiki/Bigha');

-- Replace the three made-up demo factors. A factor the owner changed is left alone.
UPDATE "districts" SET "acres_per_bigha" = b."acres_per_bigha", "bigha_size_id" = b."id"
FROM "bigha_sizes" b
WHERE b."code" = 'mp-malwa' AND ("districts"."name", "districts"."acres_per_bigha") IN (('Indore', 0.625), ('Dewas', 0.5), ('Ujjain', 0.55));
