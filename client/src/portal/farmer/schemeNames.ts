import type { Words } from '../data'

type SchemeText = { name: Words; gives: Words; who: Words; apply: Words }

const nearestCsc: Words = ['At the nearest Common Service Centre (CSC), with Aadhaar, land papers and bank passbook.', 'पास के कॉमन सर्विस सेंटर (CSC) पर। आधार, ज़मीन के कागज़ और बैंक पासबुक साथ ले जाएँ।']
const bank: Words = ['At your bank or cooperative society, with Aadhaar and land papers.', 'अपने बैंक या सहकारी समिति में। आधार और ज़मीन के कागज़ साथ ले जाएँ।']
const vet: Words = ['At the government animal hospital near you.', 'पास के सरकारी पशु अस्पताल में।']

/** Short words for each scheme key of the server (server/src/schemes/checked.ts). */
export const schemeNames: Record<string, SchemeText> = {
  pm_kisan: {
    name: ['PM-KISAN', 'पीएम-किसान'],
    gives: ['₹6,000 a year in your bank account, in 3 parts of ₹2,000.', 'साल में ₹6,000 सीधे बैंक खाते में, ₹2,000 की 3 किस्तों में।'],
    who: ['Farmer families with land in their name.', 'जिन किसान परिवारों के नाम ज़मीन है।'],
    apply: nearestCsc,
  },
  crop_insurance: {
    name: ['Crop insurance (PMFBY)', 'फ़सल बीमा (PMFBY)'],
    gives: ['Money when rain, drought, hail or pests damage your crop.', 'बारिश, सूखे, ओले या कीट से फ़सल खराब होने पर पैसा मिलता है।'],
    who: ['All farmers of notified crops, also on rented or shared land.', 'अधिसूचित फ़सल उगाने वाले सभी किसान, बटाई या किराए की ज़मीन पर भी।'],
    apply: ['At your bank or a Common Service Centre, before the last date of the season.', 'अपने बैंक या कॉमन सर्विस सेंटर पर, मौसम की आखिरी तारीख से पहले।'],
  },
  kisan_credit_card: {
    name: ['Kisan Credit Card', 'किसान क्रेडिट कार्ड'],
    gives: ['Crop loan up to ₹3 lakh at 7% interest. It is 4% if you repay on time.', '₹3 लाख तक का फ़सल ऋण 7% ब्याज पर। समय पर चुकाने पर 4% ब्याज।'],
    who: ['Farmers who grow crops, also on rented or shared land.', 'खेती करने वाले किसान, बटाई या किराए की ज़मीन पर भी।'],
    apply: bank,
  },
  animal_credit_card: {
    name: ['Kisan Credit Card for animals and fish', 'पशुपालन और मछली पालन के लिए किसान क्रेडिट कार्ड'],
    gives: ['Low interest loan for feed, medicine and care of animals or fish.', 'पशुओं या मछलियों के चारे, दवा और देखभाल के लिए कम ब्याज पर ऋण।'],
    who: ['Farmers who keep cows, buffaloes, goats, poultry or fish.', 'गाय, भैंस, बकरी, मुर्गी या मछली पालने वाले किसान।'],
    apply: bank,
  },
  drip_irrigation: {
    name: ['Drip and sprinkler subsidy', 'ड्रिप और फव्वारा सिंचाई अनुदान'],
    gives: ['The government pays part of the cost of drip or sprinkler irrigation.', 'ड्रिप या फव्वारा सिंचाई के खर्च का एक हिस्सा सरकार देती है।'],
    who: ['Farmers with land and water for irrigation.', 'जिन किसानों के पास ज़मीन और सिंचाई का पानी है।'],
    apply: ['At the horticulture or agriculture office of your district.', 'अपने ज़िले के उद्यानिकी या कृषि कार्यालय में।'],
  },
  farmer_pension: {
    name: ['Farmer pension (PM-KMY)', 'किसान पेंशन (PM-KMY)'],
    gives: ['₹3,000 pension every month after the age of 60. You pay a small amount each month until then.', '60 साल की उम्र के बाद हर महीने ₹3,000 पेंशन। तब तक हर महीने थोड़ी रकम जमा करनी होती है।'],
    who: ['Farmers aged 18 to 40 with up to 2 hectares of land.', '18 से 40 साल के किसान, जिनके पास 2 हेक्टेयर तक ज़मीन है।'],
    apply: nearestCsc,
  },
  natural_farming: {
    name: ['Natural Farming Mission', 'प्राकृतिक खेती मिशन'],
    gives: ['Training and help to farm without chemicals.', 'बिना रसायन की खेती के लिए प्रशिक्षण और मदद।'],
    who: ['Farmers who want to start natural farming.', 'जो किसान प्राकृतिक खेती शुरू करना चाहते हैं।'],
    apply: ['At the agriculture office of your block.', 'अपने ब्लॉक के कृषि कार्यालय में।'],
  },
  storage_loan: {
    name: ['Agriculture Infrastructure Fund', 'कृषि अवसंरचना कोष'],
    gives: ['3% less interest on a loan up to ₹2 crore for a storehouse, cold store or sorting unit.', 'गोदाम, कोल्ड स्टोर या छँटाई इकाई के लिए ₹2 करोड़ तक के ऋण पर 3% कम ब्याज।'],
    who: ['Farmers, farmer groups and cooperative societies.', 'किसान, किसान समूह और सहकारी समितियाँ।'],
    apply: ['On the official website, then through your bank.', 'सरकारी वेबसाइट पर, फिर अपने बैंक से।'],
  },
  mp_kisan_kalyan: {
    name: ['Mukhyamantri Kisan Kalyan Yojana', 'मुख्यमंत्री किसान कल्याण योजना'],
    gives: ['₹6,000 a year from the state, on top of PM-KISAN.', 'पीएम-किसान के अलावा राज्य सरकार से साल में ₹6,000।'],
    who: ['Madhya Pradesh farmers who get PM-KISAN.', 'मध्य प्रदेश के किसान, जिन्हें पीएम-किसान मिलता है।'],
    apply: ['Ask your village Patwari.', 'अपने गाँव के पटवारी से मिलें।'],
  },
  mp_zero_interest: {
    name: ['Crop loan without interest', 'बिना ब्याज का फ़सल ऋण'],
    gives: ['Crop loan up to ₹3 lakh at 0% interest if you repay within 12 months.', '12 महीने में चुकाने पर ₹3 लाख तक का फ़सल ऋण 0% ब्याज पर।'],
    who: ['Farmers who borrow from a cooperative society in Madhya Pradesh.', 'मध्य प्रदेश की सहकारी समिति से ऋण लेने वाले किसान।'],
    apply: ['At your cooperative society.', 'अपनी सहकारी समिति में।'],
  },
  mp_machine_subsidy: {
    name: ['Farm machine subsidy', 'कृषि यंत्र अनुदान'],
    gives: ['Up to 50% off chosen farm machines. Names are drawn by lottery.', 'चुने हुए कृषि यंत्रों पर 50% तक की छूट। नाम लॉटरी से निकलते हैं।'],
    who: ['Madhya Pradesh farmers. Dates open for a few machines at a time.', 'मध्य प्रदेश के किसान। आवेदन कुछ-कुछ यंत्रों के लिए अलग-अलग तारीख पर खुलते हैं।'],
    apply: ['Ask the agriculture office which machines are open now.', 'कृषि कार्यालय से पूछें कि अभी किन यंत्रों के लिए आवेदन खुले हैं।'],
  },
  mp_dairy_plus: {
    name: ['Mukhyamantri Dairy Plus Yojana', 'मुख्यमंत्री डेयरी प्लस योजना'],
    gives: ['50% off two Murrah buffaloes, or 75% for SC and ST families.', 'दो मुर्रा भैंसों पर 50% छूट, अनुसूचित जाति और जनजाति परिवारों को 75%।'],
    who: ['People of Madhya Pradesh with space to keep buffaloes.', 'मध्य प्रदेश के निवासी, जिनके पास भैंस रखने की जगह है।'],
    apply: vet,
  },
}
