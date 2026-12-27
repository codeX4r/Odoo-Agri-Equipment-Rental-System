/**
 * Government schemes someone checked as open. The portal we read has no "active" flag and still lists finished
 * schemes, so only these are shown. Each one leaves the page by itself after `until`: check it again, then move the date.
 * `page` is its page on Vikaspedia, when it has one. The client holds the short text for each key.
 */
export const CHECKED_ON = "2026-12-27";
const BUDGET_YEAR = "2027-03-31";

type Checked = { key: string; state: string | null; until: string; page?: string; site: string };
const central = (key: string, page: string, site: string, until = BUDGET_YEAR): Checked => ({ key, state: null, until, page: `schemes-for-farmers/${page}`, site });
const MP = "Madhya Pradesh";

export const checked: Checked[] = [
  central("pm_kisan", "pradhan-mantri-kisan-samman-nidhi", "https://pmkisan.gov.in/", "2031-03-31"),
  central("crop_insurance", "crop-insurance-schemes", "https://pmfby.gov.in/"),
  central("kisan_credit_card", "credit-facility-for-farmers", "https://fasalrin.gov.in/"),
  central("animal_credit_card", "kcc-for-animal-husbandry-and-fisheries", "https://fasalrin.gov.in/"),
  central("drip_irrigation", "pradhan-mantri-krishi-sinchai-yojana", "https://pdmc.da.gov.in/"),
  central("farmer_pension", "pm-kisan-maan-dhan-yojana", "https://maandhan.in/"),
  central("natural_farming", "national-mission-on-natural-farming", "https://naturalfarming.dac.gov.in/"),
  central("storage_loan", "agriculture-infrastructure-fund", "https://agriinfra.dac.gov.in/"),
  { key: "mp_kisan_kalyan", state: MP, until: BUDGET_YEAR, site: "https://saara.mp.gov.in/" },
  { key: "mp_zero_interest", state: MP, until: BUDGET_YEAR, site: "https://cooperatives.mp.gov.in/" },
  { key: "mp_machine_subsidy", state: MP, until: BUDGET_YEAR, site: "https://mpkrishi.mp.gov.in/" },
  { key: "mp_dairy_plus", state: MP, until: BUDGET_YEAR, site: "https://mpdah.gov.in/", page: "state-specific-schemes/welfare-schemes-of-madhya-pradesh/mukhyamantri-dairy-plus-yojana" },
];
