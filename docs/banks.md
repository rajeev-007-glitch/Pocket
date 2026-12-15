# Bank SMS matching

Pocket recognises selected sender headers for 30 Indian banks. Choose a bank in profile settings, save, then tap **Scan SMS**. The list below describes the app's matching rules. Header registration and actual templates can change. A matching sender does not establish authenticity.

| Suggested profile name | Other accepted names | Header codes |
| --- | --- | --- |
| State Bank of India | SBI, SBI Card, SBI Cards | SBI SBIINB SBIUPI SBIATM SBIPSG SBICRD SBICCP SBIUPA SBIBNK |
| Punjab National Bank | PNB | PNB PNBSMS |
| Bank of Baroda | BOB | BOB BOBBNK BOBTXN BARBSM |
| Bank of India | BOI | BOISML |
| Bank of Maharashtra | BOM | MAHABK |
| Canara Bank | Canara | CANBNK CNRBNK CANARA |
| Central Bank of India | CBI | CENTBK |
| Indian Bank | Indian | INDBNK INDBKS INDIAN |
| Indian Overseas Bank | IOB | IOBSMS |
| Punjab & Sind Bank | PSB, Punjab Sind Bank | PSBANK |
| UCO Bank | UCO | UCOBNK |
| Union Bank of India | Union Bank, UBI | UBISMS |
| Axis Bank | Axis | AXIS AXISBK AXISIN AXISMR AXISBN AXISCC |
| HDFC Bank | HDFC | HDFC HDFCBK HDFCBN HDFCCC |
| ICICI Bank | ICICI | ICICI ICICIB |
| Kotak Mahindra Bank | Kotak, Kotak Mahindra, Kotak 811 | KOTAKB KOTAKM KOTAK |
| IDFC First Bank | IDFC, IDFC First | IDFCBK IDFCFB IDFCFBANK |
| IndusInd Bank | IndusInd | INDUSB INDUSA |
| Federal Bank | Federal | FEDBK FEDERA FEDERALBNK |
| YES Bank | Yes | YESBK YESBNK |
| IDBI Bank | IDBI | IDBI IDBIBK IDBIBNK |
| RBL Bank | RBL | RBLBNK |
| South Indian Bank | SIB | SIBANK |
| Karnataka Bank | Karnataka, KBL | KTKBNK KARNBK KARNATAKA |
| DBS Bank | DBS, DBS Bank India | DBSBNK |
| AU Small Finance Bank | AU Bank, AU SFB | AUBANK |
| Equitas Small Finance Bank | Equitas, Equitas Bank, Equitas SFB | EQUITAS EQUITB |
| Airtel Payments Bank | Airtel, Airtel Bank | AIRBNK |
| Jio Payments Bank | Jio, Jio Bank | JIOBKS JIOBK JIOPAY |
| India Post Payments Bank | IPPB | IPPBNK |

## How to test

- Pocket removes the two-letter carrier prefix and service, transaction or government suffix. Promotional headers ending in `-P` are rejected.
- Only banks configured in the current profile are eligible. Full bank names and the listed aliases are matched without case or punctuation. Use a listed name instead of a nickname such as "Salary account".
- The parser looks for English INR amounts and a payment direction. The scan summary distinguishes new alerts, previously processed messages, unrecognised senders and unsupported formats.
- Coverage is tested with synthetic messages. A supported bank may still have unrecognised SMS formats. Report only a sender header and a fictional example. Do not post real financial messages.

## Reference material

Header mappings were cross-checked against the [TRAI header register](https://www.trai.gov.in/sites/default/files/2024-09/List_SMS_Headers_16062020_0.pdf) and examples in [BankSMSParser](https://github.com/rahatsayyed/BankSMSParser), [Cashiro](https://github.com/ritesh-kanwar/Cashiro/blob/main/docs/BANK_SUPPORT.md) and [historical SMS rules](https://gist.github.com/vs4vijay/925ebb800407535ad412982033771faa). The TRAI register is historical. In particular, INDBNK maps to Indian Bank and INDUSB to IndusInd.
