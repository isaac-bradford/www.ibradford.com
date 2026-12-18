const inv = (text) => ({ text, invert: true });

export const SCREEN_1 = [
    ["#45   11456         11089         11893         11972      11315"],
    ["PRT CON. 3.4.5.   SECTRAN 9.4.3.               PORT STAT: SD-345"],
    [""],
    [""],
    ["(311) 699-7305"],
    [""],
    [""],
    [""],
    [""],
    [""],
    [""],
    [inv("                  ")],
];

export const SCREEN_2_HEADER = [
    ["(311) 767-8739"],
    ["(311) 936-2364"],
    ["-        PRT. STAT.                                    CRT. DEF."],
    [inv("         "), "======================================================="],
];

export const SCREEN_2_FLASH = [
    ...SCREEN_2_HEADER,
    ["         3453                                               3594"],
];

export const SCREEN_2_BODY = [
    ["FSKDJLSD: SDSDKJ: SDFJSL:               DKSJL: SKFJJ: SDKFJLJ:  "],
    ["SYSPROC FUNCT READY                   ALT NET READY"],
    ["CPU AUTH RV-345-AX8             SYSCOMP STATUS: ALL PORTS ACTIVE"],
    ["22/34534.90/3209                                11CVB-3904-39490"],
    ["(311) 936-2364"],
    [inv("                                                                ")],
    ["(311) 936-3582"],
    ["22/34534.90/3209                                11CVB-3904-39490"],
];

export const SCREEN_3 = [
    ["12934-AD-43KJ: CONTR PAK"],
    [""],
    [""],
    ["(311) 767-1083"],
    [""],
    [""],
    [""],
    [""],
    [""],
    [""],
    [""],
    ["FLD CRS: 33.34.543     HPBS: 34/56/67/83     STATUS FLT  034/304"],
];

export const SCREEN_4 = [
    [inv("                  ")],
    [""],
    ["1145-45-F6-3456         WOPR STATUS: TRAK OFF        PROM ACTIVE"],
    ["#45:45:45 WER:45/29/01 XCOMP:43239582 YCOMP:3492930D ZCOMP:34390"],
    ["                                                ", inv("                ")],
    [""],
    [""],
    [""],
    [""],
    ["         PRT. STAT.                                    CRT. DEF."],
    ["(311) 936-3582 ================================================="],
    ["         3453                                               3594"],
];

export const SCREEN_5 = [
    ["FL342    TK01   BM93   RG01   PZ90   GJ82   FP03   ZW08     JH89"],
    [""],
    ["REF TOPCON: 43.45342.349"],
    [""],
    [""],
    ["SYSPROC FUNCT READY                   ALT NET READY"],
    [""],
    [""],
    [""],
    [""],
    [""],
    ["CPU AUTH RV-345-AX8             SYSCOMP STATUS: ALL PORTS ACTIVE"],
];

export const SCREEN_6 = [
    ["(311) 936-2364"],
    ["****************************************************************"],
    [""],
    [""],
    [inv("1145-45-F6-3456                                       NORAD     ")],
    [""],
    [""],
    [""],
    [""],
    [""],
    [""],
    ["3434EKSDFJOWANDO  98432-KDFJ;L   00492-ASDFJKL;    45-3920-WOPR"],
];

export const CUTAWAY_BURSTS = [
    { screen: null, ms: 150 },
    { screen: SCREEN_1, ms: 350 },
    { screen: SCREEN_3, ms: 250 },
    { screen: null, ms: 120 },
    { screen: [...SCREEN_2_HEADER, ...SCREEN_2_BODY], ms: 550 },
    { screen: SCREEN_5, ms: 300 },
    { screen: null, ms: 130 },
    { screen: SCREEN_4, ms: 500 },
    { screen: SCREEN_1, ms: 300 },
    { screen: null, ms: 150 },
    { screen: SCREEN_3, ms: 300 },
    { screen: SCREEN_5, ms: 400 },
    { screen: SCREEN_4, ms: 450 },
    { screen: null, ms: 150 },
];
