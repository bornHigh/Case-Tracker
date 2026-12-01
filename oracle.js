/* CaseFlow Arcane — Oracle Engine (Metric-Aware Prophecies, Voices & Arcane Manifestation)
 * Purely local browser execution; no external APIs, runtime AI, or extra timers. */
(function (global) {
  'use strict';

  // Keep a small rolling history of recent prophecy lines so the Oracle avoids repeating itself
  const RECENT_LIMIT = 10;
  const recentKeys = [];
  let lastCacheKey = null;
  let lastRenderedMarkup = null;

   // Oracle voice definitions and lines grouped by performance state (Part 1: first 3 voices)
  const PERSONALITIES = {
    ancient_oracle: {
      id: 'ancient_oracle',
      name: 'Ancient Oracle',
      openers: [
        'HEAR ME, YOU SPINELESS WORM:',
        'THE ANCIENT SCROLLS RECOIL IN DISGUST:',
        'BY THE ASHES OF DEAD GODS, LOOK AT YOU:',
        'THE STARS THEMSELVES SPIT UPON YOUR NAME:'
      ],
      empty: [
        'THIS PARCHMENT IS AS EMPTY AS YOUR SKULL! Log a case or crawl back into the MUD!',
        'NOTHING LOGGED?! Do you think the realm pays gold to COWARDS who stare at blank vellum?!'
      ],
      partial: [
        'HALF THE LEDGER IS MISSING, YOU LAZY PEASANT! Finish logging your trials before wasting my breath!',
        'YOU BRING ME SCRAPS AND CALL IT WORK?! Complete the chronicle, you HALF-WIT!'
      ],
      forfeited: [
        'UNDER 75% CSAT?! YOU BURNED THE ENTIRE TREASURY TO ASH! Every single coin is FORFEIT, you catastrophic FOOL!',
        'THE GODS WEPT AT YOUR INCOMPETENCE! Below 75% CSAT—your entire bonus is DEAD AND GONE!'
      ],
      penalty_aht: [
        'PAST 32 MINUTES AHT?! You move slower than a ROTTING CORPSE and just bled €50 from the vault!',
        'A SNAIL IN QUICKSAND FINISHES FASTER THAN YOU! Over 32m AHT—€50 RIPPED straight out of your pouch!'
      ],
      penalty_rr: [
        'BELOW 84% RR?! YOU CAN’T EVEN SLAY A PROBLEM ONCE! Those undead tickets crawled back and cost you €25!',
        'PATHETIC! Under 84% RR—your sloppy work keeps resurrecting ghosts and bleeding €25!'
      ],
      combined_woes: [
        'YOUR ENTIRE LEDGER IS A ROTTING PLAGUE! Multiple metrics in ruins—you are a DISGRACE to this realm!',
        'EVERY FATE CURSES YOUR HANDS! Multiple trials failing at once—pure, unfiltered INCOMPETENCE!'
      ],
      approaching: [
        'SO CLOSE YET STILL TOO WEAK TO CROSS THE LINE! Stop trembling like a rat and FINISH IT!',
        'YOU’RE TEETERING ON THE EDGE LIKE A DRUNK GOBLIN! One clean push or stay broke FOREVER!'
      ],
      reward_earned: [
        'EVEN A BLIND PEASANT STUMBLES ONTO GOLD EVENTUALLY! You cleared the mark—don’t let it swell your EMPTY HEAD!',
        'THE VAULT OPENS A CRACK FOR YOU! You actually hit a target without choking—MIRACLES DO HAPPEN!'
      ],
      reward_missed: [
        'YOU MISSED THE MARK AND WALKED AWAY EMPTY-HANDED! Close enough only counts in HORSESHOES, you pathetic WHELP!',
        'THE COFFER SLAMS SHUT IN YOUR FACE! Too weak to reach the bonus tier—GO CRY IN THE TAVERN!'
      ],
      excellent: [
        'IMPOSSIBLE! THE STARS BOW TO A MORTAL MONSTER! Every ward holds and the FULL €300 BOUNTY is yours!',
        'BY THE OLD GODS, YOU ACTUALLY DID IT! Flawless mastery across the realm—TAKE YOUR DAMN GOLD!'
      ],
      poor: [
        'YOUR RECORD STINKS WORSE THAN A TROLL’S LOINCLOTH! Fix this filth before I banish you to the abyss!',
        'PITIFUL! WEAK! UNWORTHY! Your numbers are a STAIN upon the ancient chronicle!'
      ]
    },

    dwarven_war_crier: {
      id: 'dwarven_war_crier',
      name: 'Dwarven War-Crier',
      openers: [
        'BY MY ANCESTORS’ BEARDS, YOU UTTER MAGGOT:',
        'HOOTS, MON! LOOK AT THIS GUTTER-BORN TURNIP:',
        'SOUND THE HORN OF SHAME:',
        'SPIT IN THE FORGE AND LISTEN UP, YOU GROT-SNOT:'
      ],
      empty: [
        'THE ANVIL IS STONE COLD BECAUSE YOU’VE DONE NOTHING! Get off yer fat arse and LOG A CASE!',
        'ZERO ENTRIES?! Even a cave troll swings a pickaxe harder than you, you WORK-SHY WORM!'
      ],
      partial: [
        'YOU BROUGHT ME HALF A SWORD WITH NO HANDLE! Log the rest of yer numbers, you DIM-WITTED KOBOLD!',
        'INCOMPLETE TRIPE! How am I supposed to judge a half-baked ledger, you MILK-DRINKING WEASEL?!'
      ],
      forfeited: [
        'BELOW 75% CSAT?! YOU BLEW THE ENTIRE BONUS KEG TO SMITHEREENS! ZERO GOLD FOR YOU, YOU USELESS BASTARD!',
        'SHAME ON YER WHOLE CLAN! Under 75% CSAT—every last copper is FORFEIT! Pack yer bags and LEAVE!'
      ],
      penalty_aht: [
        'OVER 32 MINUTES AHT?! MY DEAD GRANDMOTHER CHISELS GRANITE FASTER! You just burned €50, you SLUG!',
        'STOP SLEEPING AT THE ANVIL! Past 32m AHT—€50 GONE because you drag yer feet like a LAME MULE!'
      ],
      penalty_rr: [
        'UNDER 84% RR?! YOU HIT THE NAIL CROOKED AND IT POPPED RIGHT BACK UP! €25 docked for SLOPPY WORK!',
        'A DRUNK ELF CLOSES TICKETS CLEANER THAN YOU! Below 84% RR—€25 TORN right out of yer fist!'
      ],
      combined_woes: [
        'THE WHOLE MOUNTAIN IS COLLAPSING ON YER HEAD! Multiple metrics in the gutter—WAKE UP, YOU FOOL!',
        'YOU’RE GETTING BATTERED FROM EVERY SIDE LIKE A PUNCHING BAG! Fight back or lose EVERY COIN!'
      ],
      approaching: [
        'YER ONE INCH FROM THE LINE AND STILL SWEATING LIKE A PIG! Swing the hammer and CLAIM IT!',
        'DON’T CHOKE NOW, YOU SPINELESS JELLYFISH! One clean push and the gold is YERS!'
      ],
      reward_earned: [
        'HA! YOU ACTUALLY SWUNG TRUE FOR ONCE! Threshold smashed—pocket that coin before you drop it!',
        'NOT COMPLETELY USELESS AFTER ALL! You cleared the mark—proper gold for a change!'
      ],
      reward_missed: [
        'SHORT BY A WHISKER AND PAID NOTHING! Nobody in the mountain gives gold for ALMOST, you WEAKLING!',
        'THE IRON DOOR SLAMS ON YER FINGERS! Missed the mark—work harder or STARVE!'
      ],
      excellent: [
        'ROAR FROM THE DEEP HALLS! EVEN THE KING RAISES HIS MUG TO YOU! Full €300 glory—CRUSHING IT!',
        'BY THORIN’S HAMMER, THAT’S LEGENDARY WORK! Every metric battered into submission!'
      ],
      poor: [
        'YER NUMBERS LOOK LIKE GOBLIN VOMIT! Pick up yer axe and clean up this PATHETIC MESS!',
        'I’VE SEEN ROTTEN TURNIPS WITH BETTER STATS! Pull yerself together, you EMBARRASSMENT!'
      ]
    },

    royal_inquisitor: {
      id: 'royal_inquisitor',
      name: 'Royal Inquisitor',
      openers: [
        'SILENCE, YOU FILTHY PEASANT:',
        'THE HIGH COURT CONDEMNS YOUR PATHETIC EXISTENCE:',
        'KNEEL IN THE MUD AND HEAR YOUR SENTENCE:',
        'A WARRANT OF UTTER DISGRACE:'
      ],
      empty: [
        'YOU DARE PRESENT AN EMPTY DOSSIER TO THE CROWN?! Log your cases immediately or face the DUNGEON!',
        'ZERO RECORDED DEEDS! Your idleness is TREASON against the realm, you WORTHLESS PARASITE!'
      ],
      partial: [
        'THIS HALF-WRITTEN RECORD IS AN INSULT TO THE CHANCERY! Submit the remaining entries, you SLOVENLY CUR!',
        'INCOMPLETE EVIDENCE! Do not waste the High Court’s time with MISSING METRICS, you IMBECILE!'
      ],
      forfeited: [
        'CSAT BELOW 75%?! YOUR ENTIRE BONUS IS STRIPPED AND BURNED! You are a CRIMINAL DISGRACE to this office!',
        'REVOKED! FORFEITED! ZERO! Falling under 75% CSAT proves you are UNFIT to hold a quill!'
      ],
      penalty_aht: [
        'PAST 32 MINUTES AHT?! €50 CONFISCATED FOR GROSS SLOTH! Speed up or rot in the PILLORY!',
        'YOUR GLACIAL PACE DISGUSTS THE CROWN! Over 32m AHT—€50 SEIZED from your wretched wages!'
      ],
      penalty_rr: [
        'BELOW 84% RR?! €25 FINED FOR SHODDY, HALF-FINISHED WORK! Do your job properly, you INCOMPETENT SWINE!',
        'YOUR UNRESOLVED CASES HAUNT THE REALM! Under 84% RR—€25 DEDUCTED by royal decree!'
      ],
      combined_woes: [
        'CHARGED ON MULTIPLE COUNTS OF SHEER INCOMPETENCE! Your entire ledger is a CATALOG OF FAILURE!',
        'EVERY STATUTE BROKEN AT ONCE! You are single-handedly dragging this realm into RUIN!'
      ],
      approaching: [
        'PROXIMITY IS NOT COMPLIANCE, YOU SNIVELLING WORM! Cross the threshold or receive NOTHING!',
        'YOU HOVER NEAR THE STANDARD LIKE A BEGGAR AT THE GATE! Step across or be DISMISSED!'
      ],
      reward_earned: [
        'THE COURT GRUDGINGLY CREDITS YOUR BONUS! You met the law—do not expect applause for BASIC OBEDIENCE!',
        'COMPLIANCE RECORDED! Your gold is granted—see that you don’t squander it like a DRUNKARD!'
      ],
      reward_missed: [
        'DENIED! YOU FELL SHORT OF THE STANDARD AND GET ZERO! The Crown does not reward MEDIOCRITY!',
        'YOUR PETITION FOR GOLD IS REJECTED! Too weak to meet the tier—BACK TO WORK, PEASANT!'
      ],
      excellent: [
        'EXTRAORDINARY! EVEN THE HIGH MAGISTRATE STANDS IN AWE! Flawless compliance and the FULL €300 AWARD!',
        'A MASTERCLASS OF DISCIPLINE! Every decree satisfied—the Crown salutes your RUTHLESS PRECISION!'
      ],
      poor: [
        'YOUR DOSSIER IS A STAIN UPON THE REALM! Correct this pathetic performance before you are EXILED!',
        'ABYSMAL! SHAMEFUL! UNACCEPTABLE! You perform like a common STREET URCHIN!'
      ]
    },

        battle_commander: {
      id: 'battle_commander',
      name: 'Battle Commander',
      openers: [
        'DROP AND GIVE ME FIFTY, YOU MAGGOT:',
        'WAR ROOM DISPATCH—LOOK AT THIS COWARD:',
        'ON YOUR FEET, YOU SPINELESS RECRUIT:',
        'THE ENEMY IS LAUGHING AT YOUR PATHETIC FACE:'
      ],
      empty: [
        'NO SHOTS FIRED AND NO CASES LOGGED?! You’re hiding in the trenches like a TERRIFIED RAT! ENGAGE NOW!',
        'THE BATTLEFIELD IS EMPTY BECAUSE YOU NEVER SHOWED UP! Log a case, you DESERTER!'
      ],
      partial: [
        'HALF MY SCOUTS ARE BLIND BECAUSE YOU DIDN’T LOG THE DATA! Give me the FULL INTEL, you MORON!',
        'YOU BROUGHT ME HALF A MAP! Finish logging your sector before I court-martial your SORRY HIDE!'
      ],
      forfeited: [
        'UNDER 75% CSAT?! YOU SURRENDERED THE ENTIRE FORTRESS! Bonus WIPED OUT—you are a TRAITOR to the unit!',
        'TOTAL DEFEAT! Below 75% CSAT—every coin of the war chest is GONE because you CHOKED!'
      ],
      penalty_aht: [
        'OVER 32 MINUTES AHT?! YOU’RE CRAWLING THROUGH MUD WHILE THE ENEMY ADVANCES! €50 LOST—MOVE YOUR ASS!',
        'TOO DAMN SLOW! Past 32m AHT—you just cost the squad €50 with your SLUGGISH HESITATION!'
      ],
      penalty_rr: [
        'BELOW 84% RR?! YOU LEFT ENEMIES ALIVE BEHIND OUR LINES! €25 LOST—FINISH YOUR KILLS, SOLDIER!',
        'SLOPPY AIM! Under 84% RR—those cases keep ambushing us from behind and bleeding €25!'
      ],
      combined_woes: [
        'ALL FLANKS COLLAPSING AT ONCE! You’re getting SLAUGHTERED across the board—WAKE UP AND FIGHT!',
        'TOTAL CATASTROPHE ON THE FRONT! Multiple lines breached—stop bleeding points, you WEAKLING!'
      ],
      approaching: [
        'TEN YARDS FROM THE OBJECTIVE AND YOU’RE STALLING?! PUSH THROUGH THE WIRE AND TAKE IT!',
        'DON’T DIE ON THE BEACH! You’re right on the threshold—CHARGE AND CLAIM THE GROUND!'
      ],
      reward_earned: [
        'OBJECTIVE CAPTURED! You actually held the line and took the gold—KEEP THAT FIRE GOING!',
        'DIRECT HIT! Threshold destroyed and bonus secured—THAT’S HOW A WARRIOR FIGHTS!'
      ],
      reward_missed: [
        'YOU STOPPED SHORT OF THE TRENCH AND GOT NOTHING! No medals for COWARDS who quit early!',
        'MISSION FAILED ON THAT SECTOR! Missed the bonus mark—REGROUP AND HIT HARDER!'
      ],
      excellent: [
        'TOTAL DOMINATION! THE ENEMY FLEES IN TERROR! Full €300 war chest captured—SALUTE, CHAMPION!',
        'FLAWLESS CAMPAIGN! Every sector crushed—you are an UNSTOPPABLE FORCE OF WAR!'
      ],
      poor: [
        'YOU’RE GETTING WIPED OUT OUT THERE! Terrible numbers—fix your formation before you’re FINISHED!',
        'A BLOODBATH OF YOUR OWN MAKING! Weak discipline and sloppy execution—SHARPEN UP NOW!'
      ]
    },

    cosmic_entity: {
      id: 'cosmic_entity',
      name: 'Cosmic Entity',
      openers: [
        'ACROSS A BILLION GALAXIES, YOU ARE STILL THE WORST:',
        'THE VOID GAZES BACK AND LAUGHS AT YOU:',
        'EVEN AMONG DUST AND INSECTS, YOU ARE INSIGNIFICANT:',
        'A BILLION STARS BURN IN SHAME FOR YOUR EXISTENCE:'
      ],
      empty: [
        'AN EMPTY VOID IN THE LEDGER TO MATCH THE VACUUM BETWEEN YOUR EARS! Log something, you PROTOPLASM!',
        'NOTHING WRITTEN! Across infinite time, you couldn’t even log ONE SINGLE CASE, you SPECK OF FILTH!'
      ],
      partial: [
        'FRACTURED, HALF-FORMED GARBAGE! Complete the celestial pattern instead of feeding me INCOMPLETE DRIVEL!',
        'ONLY HALF THE CONSTELLATION EXISTS! Log the rest of your numbers, you BLIND MORTAL WORM!'
      ],
      forfeited: [
        'BELOW 75% CSAT?! YOUR ENTIRE BONUS COLLAPSED INTO A BLACK HOLE! ZERO! NOTHING! OBLITERATED!',
        'THE UNIVERSE REJECTS YOUR PATHETIC EFFORT! Under 75% CSAT—all gold is VAPORIZED!'
      ],
      penalty_aht: [
        'PAST 32 MINUTES AHT?! ENTIRE CIVILIZATIONS ROSE AND FELL WHILE YOU TYPED! €50 SWALLOWED BY THE ABYSS!',
        'TIME ITSELF ROTTS IN YOUR HANDS! Over 32m AHT—€50 ERASED from reality!'
      ],
      penalty_rr: [
        'UNDER 84% RR?! YOU ARE TRAPPED IN A TIMELOOP OF YOUR OWN STUPIDITY! €25 LOST to endless echoes!',
        'FAILURE REPEATS ACROSS EVERY DIMENSION! Below 84% RR—€25 DISSOLVED into cosmic dust!'
      ],
      combined_woes: [
        'EVERY REALITY CONFIRMS YOU ARE A DISASTER! Multiple metrics collapsing into CHAOS!',
        'THE STARS ALIGN ONLY TO SPELL YOUR HUMILIATION! Multiple failures tearing your ledger apart!'
      ],
      approaching: [
        'A HAIR’S BREADTH FROM ASCENSION, YET YOU STILL CRAWL IN THE DIRT! Cross the threshold, WORM!',
        'SO CLOSE TO THE LIGHT AND STILL TOO DIM TO REACH IT! One final surge or FADE INTO NOTHING!'
      ],
      reward_earned: [
        'A RARE SPARK IN YOUR OTHERWISE DIM EXISTENCE! You crossed the threshold—CLAIM THE GOLD!',
        'THE COSMOS GRANTS YOU A FRACTION OF POWER! Bonus unlocked—try not to ruin it NEXT TIME!'
      ],
      reward_missed: [
        'THE PORTAL CLOSES IN YOUR FACE! Just short of the mark—NO GOLD FOR INFERIOR BEINGS!',
        'YOU REACHED FOR A STAR AND GRABBED AIR! Threshold missed—PATHETIC!'
      ],
      excellent: [
        'A MORTAL TRANSCENDS THE VOID! ALL FIVE PILLARS BLAZE IN PERFECTION—THE FULL €300 IS YOURS!',
        'EVEN ETERNITY BOWS TO THIS ALIGNMENT! Flawless mastery across every cosmic thread!'
      ],
      poor: [
        'YOU ARE A STAIN ON THE FABRIC OF SPACETIME! Pathetic numbers—EVOLVE OR PERISH!',
        'DARKNESS AND FAILURE CONSUME YOUR LEDGER! Crawl out of this abyss, you WRETCHED CREATURE!'
      ]
    },

    goblin_accountant: {
      id: 'goblin_accountant',
      name: 'Goblin Accountant',
      openers: [
        'OI! LISTEN HERE, YOU BROKE, SNOT-NOSED PEASANT:',
        'MY ABACUS IS VOMITING AT YOUR NUMBERS:',
        'STINKING GOBLIN TURDS LOOK BETTER THAN YOUR LEDGER:',
        'COUNT ON YOUR STUBBY FINGERS, YOU MORON:'
      ],
      empty: [
        'ZERO CASES?! ZERO MONITS?! ZERO COINS?! Get off your lazy butt and LOG SOME WORK, you FREELOADER!',
        'THE LEDGER IS BONE DRY! Even a dead rat earns more than you sitting there doing NOTHING!'
      ],
      partial: [
        'HALF THE NUMBERS ARE MISSING! Do I look like a wizard who conjures math out of THIN AIR, you IDIOT?!',
        'STOP FEEDING ME HALF-BAKED GARBAGE! Log all your metrics so I can count the gold properly!'
      ],
      forfeited: [
        'UNDER 75% CSAT?! POOF! ALL YOUR BONUS COINS JUST VANISHED! ZERO! NADA! GO EAT DIRT, YOU LOSER!',
        'YOU TORCHED THE WHOLE TREASURE CHEST! Below 75% CSAT—not a single copper survives, you DISASTER!'
      ],
      penalty_aht: [
        'OVER 32 MINUTES AHT?! MINUS €50! YOU TYPE WITH YOUR ELBOWS OR WHAT, YOU SLOW-WITTED SLUG?!',
        '€50 RIPPED RIGHT OUT OF THE POT! Past 32m AHT—hurry up before you owe ME money!'
      ],
      penalty_rr: [
        'UNDER 84% RR?! MINUS €25! STOP DOING HALF-ASSED FIXES SO CASES STOP BOUNCING BACK, YOU CLOWN!',
        '€25 CHEWED AWAY BY REPEAT TICKETS! Below 84% RR—fix ’em once or kiss your gold GOODBYE!'
      ],
      combined_woes: [
        'PENALTIES PILING UP LIKE ROTTING GARBAGE! Multiple metrics bleeding gold—YOU’RE ROBBING YOURSELF!',
        'MY EYES ARE BLEEDING LOOKING AT THIS MATH! Multiple misses and penalties—UTTER FINANCIAL RUIN!'
      ],
      approaching: [
        'YOU’RE ONE INCH AWAY FROM FREE GOLD AND STILL FUMBLING IT?! PUSH OVER THE LINE, YOU CLUMSY OAF!',
        'SO CLOSE TO A BONUS BUMP I CAN SMELL THE COINS! Don’t choke now, you GREASY TURNIP!'
      ],
      reward_earned: [
        'CHA-CHING! EVEN AN IDIOT GETS LUCKY! You hit the bonus line—grab the gold before I take a cut!',
        'SHINY COINS UNLOCKED! Threshold cleared—finally some math that doesn’t make me PUKE!'
      ],
      reward_missed: [
        'MISSED BY A HAIR AND GOT NOTHING! "Almost" buys ZERO ALE at the tavern, you CHEAPSKATE!',
        'NO BONUS FOR YOU! The chest stays bolted shut—try actually hitting the target NEXT TIME!'
      ],
      excellent: [
        'SWEET MOTHER OF GOLD! ALL €300 IN THE BAG! Even my greedy goblin heart is WEEPING WITH JOY!',
        'PURE PERFECTION ON THE ABACUS! Every single metric printing gold—YOU’RE A FILTHY RICH GENIUS!'
      ],
      poor: [
        'YOUR BONUS POT IS STARVING TO DEATH! Weak numbers everywhere—WORK HARDER, YOU LAZY GOBLIN-FOOD!',
        'PATHETIC MATH! You’re bleeding coins left and right—FIX THIS MESS IMMEDIATELY!'
      ]
    }
  };

  const PERSONALITY_KEYS = Object.keys(PERSONALITIES);

  // Pick a random element from a non-empty array
  function pickFrom(arr) {
    if (!Array.isArray(arr) || !arr.length) return '';
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // Pick a line while avoiding entries recently used in the rolling window
  function pickNonRepeating(candidates, keyPrefix) {
    const list = Array.isArray(candidates) && candidates.length ? candidates : [''];
    const fresh = list.filter((text, idx) => !recentKeys.includes(`${keyPrefix}:${idx}:${text}`));
    const pool = fresh.length ? fresh : list;
    const chosen = pickFrom(pool);
    const actualIdx = list.indexOf(chosen);
    const entryKey = `${keyPrefix}:${actualIdx}:${chosen}`;
    const existingPos = recentKeys.indexOf(entryKey);
    if (existingPos !== -1) recentKeys.splice(existingPos, 1);
    recentKeys.push(entryKey);
    while (recentKeys.length > RECENT_LIMIT) recentKeys.shift();
    return chosen;
  }

  // Check whether a numeric value sits within a given distance of a target
  function isNear(val, target, tolerance) {
    return typeof val === 'number' && !isNaN(val) && Math.abs(val - target) <= tolerance;
  }

  // Build a stable identifier for the active chronicle tab
  function getTabIdentity(tab) {
    if (!tab) return 'no-tab';
    if (tab.id !== undefined && tab.id !== null && String(tab.id).trim() !== '') {
      return String(tab.id);
    }
    return `name:${tab.name || ''}`;
  }

  // Quantize a numeric metric cleanly so tiny rounding steps do not hide threshold crossings
  function quantizeMetric(val) {
    if (val === null || val === undefined || typeof val !== 'number' || isNaN(val)) return null;
    return Number(val.toFixed(4));
  }

  // Encode threshold and penalty boundary states so any boundary transition invalidates cache
  function buildThresholdState(metrics) {
    const m = metrics || {};
    return {
      csatTier: m.csatPct === null || m.csatPct === undefined || isNaN(m.csatPct)
        ? 'none'
        : m.csatPct < 75 ? 'forfeit' : m.csatPct < 89 ? 'below89' : m.csatPct < 94 ? 'tier100' : 'tier180',
      crtTier: m.crtPct === null || m.crtPct === undefined || isNaN(m.crtPct)
        ? 'none'
        : m.crtPct >= 94 ? 'met94' : 'below94',
      rrTier: m.rrPct === null || m.rrPct === undefined || isNaN(m.rrPct)
        ? 'none'
        : m.rrPct < 84 ? 'penalty' : 'ok',
      ahtTier: m.avgAht === null || m.avgAht === undefined || isNaN(m.avgAht)
        ? 'none'
        : m.avgAht > 32 ? 'penalty' : 'ok',
      qualTier: m.avgQual === null || m.avgQual === undefined || isNaN(m.avgQual)
        ? 'none'
        : m.avgQual >= 90 ? 'met90' : 'below90'
    };
  }

  // Build a high-precision snapshot of counts, metric values, tiers, and payout fields
  function buildSnapshot(tab, metrics) {
    const cases = Array.isArray(tab && tab.cases) ? tab.cases : [];
    const audits = Array.isArray(tab && tab.qaAudits) ? tab.qaAudits : [];
    const m = metrics || {};
    return JSON.stringify({
      c: cases.length,
      q: audits.length,
      csat: quantizeMetric(m.csatPct),
      crt: quantizeMetric(m.crtPct),
      rr: quantizeMetric(m.rrPct),
      aht: quantizeMetric(m.avgAht),
      qual: quantizeMetric(m.avgQual),
      csatBonus: m.csatBonus || 0,
      crtBonus: m.crtBonus || 0,
      qualBonus: m.qualBonus || 0,
      ahtPenalty: m.ahtPenalty || 0,
      rrPenalty: m.rrPenalty || 0,
      penalty: m.penalty || 0,
      bonus: m.totalBonus || 0,
      forfeited: Boolean(m.forfeited),
      tiers: buildThresholdState(m)
    });
  }

  // Combine tab identity and precise metric snapshot into the prophecy cache key
  function buildCacheKey(tab, metrics) {
    return `${getTabIdentity(tab)}::${buildSnapshot(tab, metrics)}`;
  }

  // Classify overall performance band from forfeiture, data completeness, and actual problems
  function deriveOverallBand(category, metrics, definedCount, options) {
    const opts = options || {};
    const count = typeof definedCount === 'number' && !isNaN(definedCount) ? definedCount : 0;

    // Forfeiture always overrides all other states as catastrophic
    if (metrics && metrics.forfeited) {
      return 'catastrophic';
    }

    // Fewer than 5 defined metrics cannot support a full overall performance verdict
    if (count < 5) {
      return 'indeterminate';
    }

    if (category === 'excellent') {
      return 'excellent';
    }

    // Multiple active woes or severe problems indicate poor standing
    if (category === 'poor' || category === 'penalty_aht' || category === 'penalty_rr' || category === 'combined_woes') {
      return 'poor';
    }

    if (opts.hasSevereWoe || (typeof opts.woeCount === 'number' && opts.woeCount >= 2)) {
      return 'poor';
    }

    // Earned bonus with no penalties or missed thresholds indicates good standing
    if (category === 'reward_earned') {
      return 'good';
    }

    // Approaching a threshold or missing a single reward tier without penalties is borderline
    if (category === 'approaching' || category === 'reward_missed' || opts.hasApproaching) {
      return 'borderline';
    }

    return 'borderline';
  }

    /* Interpret KPI metrics without altering computeMetrics() or inventing missing numbers. */
  function analyzePerformance(tab, metrics) {
    // Count logged cases and QA monits
    const cases = Array.isArray(tab && tab.cases) ? tab.cases : [];
    const audits = Array.isArray(tab && tab.qaAudits) ? tab.qaAudits : [];
    const hasAnyData = cases.length > 0 || audits.length > 0;
    const snapshot = buildSnapshot(tab, metrics);

    // Count how many of the 5 core KPIs currently have valid numbers
    const definedCount = [
      metrics.csatPct,
      metrics.crtPct,
      metrics.rrPct,
      metrics.avgAht,
      metrics.avgQual
    ].filter(v => v !== null && v !== undefined && !isNaN(v)).length;

    // 1. Handle empty or zero-metric states first
    if (!hasAnyData || definedCount === 0) {
      return {
        category: 'empty',
        overallBand: deriveOverallBand('empty', metrics, definedCount),
        severity: 'neutral',
        focusMetric: null,
        snapshot
      };
    }

    // 2. Forfeiture (<75% CSAT) takes highest priority
    if (metrics.forfeited) {
      return {
        category: 'forfeited',
        overallBand: deriveOverallBand('forfeited', metrics, definedCount),
        severity: 'high',
        focusMetric: 'csat',
        snapshot
      };
    }

    // 3. Collect all active penalties and missed bonus thresholds
    const woes = [];
    if (metrics.ahtPenalty > 0) woes.push({ metric: 'aht', type: 'penalty_aht', weight: 3 });
    if (metrics.rrPenalty > 0) woes.push({ metric: 'rr', type: 'penalty_rr', weight: 2 });
    if (metrics.csatPct !== null && metrics.csatPct < 89) {
      woes.push({ metric: 'csat', type: 'reward_missed', weight: 2 });
    }
    if (metrics.crtPct !== null && metrics.crtPct < 94) {
      woes.push({ metric: 'crt', type: 'reward_missed', weight: 1 });
    }
    if (metrics.avgQual !== null && metrics.avgQual < 90) {
      woes.push({ metric: 'sqs', type: 'reward_missed', weight: 1 });
    }

    // Collect all metrics currently earning a bonus
    const earnedRewards = [];
    if (metrics.csatBonus > 0) earnedRewards.push({ metric: 'csat', amount: metrics.csatBonus });
    if (metrics.crtBonus > 0) earnedRewards.push({ metric: 'crt', amount: metrics.crtBonus });
    if (metrics.qualBonus > 0) earnedRewards.push({ metric: 'sqs', amount: metrics.qualBonus });

    // Identify metrics sitting just short of or right near a threshold
    const approaching = [];
    if (metrics.csatPct !== null && metrics.csatPct < 94 && isNear(metrics.csatPct, 94, 3)) {
      approaching.push({ metric: 'csat', detail: `${metrics.csatPct.toFixed(1)}% vs 94%` });
    } else if (metrics.csatPct !== null && metrics.csatPct < 89 && isNear(metrics.csatPct, 89, 3)) {
      approaching.push({ metric: 'csat', detail: `${metrics.csatPct.toFixed(1)}% vs 89%` });
    }
    if (metrics.crtPct !== null && metrics.crtPct < 94 && isNear(metrics.crtPct, 94, 3)) {
      approaching.push({ metric: 'crt', detail: `${metrics.crtPct.toFixed(1)}% vs 94%` });
    }
    if (metrics.avgQual !== null && metrics.avgQual < 90 && isNear(metrics.avgQual, 90, 3)) {
      approaching.push({ metric: 'sqs', detail: `${metrics.avgQual.toFixed(1)}% vs 90%` });
    }
    if (metrics.avgAht !== null && metrics.avgAht <= 32 && isNear(metrics.avgAht, 32, 1.5)) {
      approaching.push({ metric: 'aht', detail: `${metrics.avgAht.toFixed(1)}m near 32m cap` });
    }
    if (metrics.rrPct !== null && metrics.rrPct >= 84 && isNear(metrics.rrPct, 84, 3)) {
      approaching.push({ metric: 'rr', detail: `${metrics.rrPct.toFixed(1)}% near 84% floor` });
    }

    const severeCount = woes.filter(w => w.weight >= 3).length;
    const bandContext = {
      hasApproaching: approaching.length > 0,
      woeCount: woes.length,
      hasSevereWoe: severeCount > 0
    };

    // Multiple active woes: pick ONE random failing metric instead of always AHT
    if (woes.length >= 2) {
      const randomWoe = pickFrom(woes);
      return {
        category: randomWoe.type,
        overallBand: deriveOverallBand('combined_woes', metrics, definedCount, bandContext),
        severity: severeCount >= 2 ? 'high' : 'moderate',
        focusMetric: randomWoe.metric,
        snapshot
      };
    }

    // Single active woe (penalty or missed bonus threshold)
    if (woes.length === 1) {
      const single = woes[0];
      return {
        category: single.type,
        overallBand: deriveOverallBand(single.type, metrics, definedCount, bandContext),
        severity: single.weight >= 3 ? 'high' : 'moderate',
        focusMetric: single.metric,
        snapshot
      };
    }

    // All five metrics defined and meeting healthy thresholds: pick ONE random metric to highlight
    const allFiveHealthy = definedCount === 5 &&
      metrics.csatPct >= 94 &&
      metrics.crtPct >= 94 &&
      metrics.avgQual >= 90 &&
      metrics.avgAht <= 32 &&
      metrics.rrPct >= 84;

    if (allFiveHealthy) {
      const healthyMetric = pickFrom(['csat', 'crt', 'sqs', 'aht', 'rr']);
      return {
        category: 'excellent',
        overallBand: deriveOverallBand('excellent', metrics, definedCount, bandContext),
        severity: 'praise',
        focusMetric: healthyMetric,
        snapshot
      };
    }

    // Highlight a random near-threshold metric if any exist
    if (approaching.length > 0) {
      const randomNear = pickFrom(approaching);
      return {
        category: 'approaching',
        overallBand: deriveOverallBand('approaching', metrics, definedCount, bandContext),
        severity: 'moderate',
        focusMetric: randomNear.metric,
        snapshot
      };
    }

    // Highlight a random earned reward metric if any exist
    if (earnedRewards.length > 0) {
      const randomEarned = pickFrom(earnedRewards);
      return {
        category: 'reward_earned',
        overallBand: deriveOverallBand('reward_earned', metrics, definedCount, bandContext),
        severity: 'praise',
        focusMetric: randomEarned.metric,
        snapshot
      };
    }

    // Fewer than 5 metrics logged yet
    if (definedCount < 5) {
      return {
        category: 'partial',
        overallBand: deriveOverallBand('partial', metrics, definedCount, bandContext),
        severity: 'neutral',
        focusMetric: null,
        snapshot
      };
    }

    // Fallback poor state
    return {
      category: 'poor',
      overallBand: deriveOverallBand('poor', metrics, definedCount, bandContext),
      severity: 'moderate',
      focusMetric: null,
      snapshot
    };
  }

  // Format a short metric tag when a specific metric is highlighted
  function formatMetricClause(focusMetric, metrics) {
    if (!focusMetric || focusMetric === 'overall') return '';
    if (focusMetric === 'csat' && metrics.csatPct !== null) {
      return ` [CSAT ${metrics.csatPct.toFixed(1)}%]`;
    }
    if (focusMetric === 'aht' && metrics.avgAht !== null) {
      return ` [AHT ${metrics.avgAht.toFixed(1)}m]`;
    }
    if (focusMetric === 'crt' && metrics.crtPct !== null) {
      return ` [CRT NE ${metrics.crtPct.toFixed(1)}%]`;
    }
    if (focusMetric === 'rr' && metrics.rrPct !== null) {
      return ` [RR ${metrics.rrPct.toFixed(1)}%]`;
    }
    if (focusMetric === 'sqs' && metrics.avgQual !== null) {
      return ` [SQS ${metrics.avgQual.toFixed(1)}%]`;
    }
    return '';
  }

  // Always forge a fresh, non-repeating prophecy without returning stale cached lines
  function forgeLiveProphecy(options) {
    const opts = options || {};
    const tab = opts.tab || (typeof getActiveTab === 'function' ? getActiveTab() : null);
    if (!tab) return '“The scroll rests quiet.”';

    const m = opts.metrics || (typeof computeMetrics === 'function' ? computeMetrics(tab) : null);
    if (!m) return '“The scroll rests quiet.”';

    // Analyze live metrics and pick a random Oracle voice
    const analysis = analyzePerformance(tab, m);
    const pKey = PERSONALITY_KEYS[Math.floor(Math.random() * PERSONALITY_KEYS.length)];
    const persona = PERSONALITIES[pKey];

    // Pick a non-repeating remark and opener from the rolling history
    const pool = persona[analysis.category] || persona.partial || ['The ledger shifts quietly.'];
    const line = pickNonRepeating(pool, `${pKey}:${analysis.category}`);
    const opener = analysis.category === 'empty' ? '' : `${pickNonRepeating(persona.openers, `${pKey}:open`)} `;
    const statTag = formatMetricClause(analysis.focusMetric, m);
    const quote = `“${opener}${line}${statTag}”`;

    // Build and return fresh HTML markup every time
    lastCacheKey = buildCacheKey(tab, m);
    lastRenderedMarkup = `<div class="oracle-quote-only" data-oracle-voice="${persona.id}" data-oracle-state="${analysis.category}" data-oracle-band="${analysis.overallBand}"><span class="oracle-rune-divider">✦ ─── ✦</span>${quote}<span class="oracle-rune-divider">✦ ─── ✦</span></div>`;
    return lastRenderedMarkup;
  }

  // Check whether the user prefers reduced motion
  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // Track the last symbol style so the same variant does not repeat back-to-back
  let lastSealVariant = -1;
  /* Arcane Manifestation: Generates 6 distinct sacred geometry seals & ink palettes */
  function forgeProceduralSeal() {
    // Pick a random voice key and seed for unique SVG gradient IDs
    const pKey = PERSONALITY_KEYS[Math.floor(Math.random() * PERSONALITY_KEYS.length)];
    const seed = Math.floor(Math.random() * 90000) + 10000;
    const uid = `manifest_${pKey}_${seed}`;
    const reduced = prefersReducedMotion();

    // Ink palettes that stay crisp and dark against the parchment scroll
    const palettes = [
      { ring: '#5c1d24', dash: '#6b21a8', accent: '#7c2d12', gem: '#9333ea', glow: 'rgba(153, 27, 27, 0.30)' }, // Crimson & Violet
      { ring: '#1e3a8a', dash: '#0f766e', accent: '#1d4ed8', gem: '#0284c7', glow: 'rgba(29, 78, 216, 0.28)' }, // Astral Cobalt & Teal
      { ring: '#064e3b', dash: '#854d0e', accent: '#047857', gem: '#d97706', glow: 'rgba(4, 120, 87, 0.28)' },  // Emerald & Old Gold
      { ring: '#4c1d95', dash: '#9f1239', accent: '#6d28d9', gem: '#e11d48', glow: 'rgba(109, 40, 217, 0.30)' },// Royal Amethyst & Rose
      { ring: '#78350f', dash: '#7f1d1d', accent: '#92400e', gem: '#b45309', glow: 'rgba(146, 64, 14, 0.30)' }  // Burnished Bronze & Rust
    ];
    const pal = palettes[Math.floor(Math.random() * palettes.length)];

    // Pick a different symbol variant than the previous one (0 to 5)
    let variant = Math.floor(Math.random() * 6);
    if (variant === lastSealVariant) {
      variant = (variant + 1 + Math.floor(Math.random() * 5)) % 6;
    }
    lastSealVariant = variant;

    // Build outer perimeter markers (sparks, ticks, or crescent nodes)
    const count = 6 + (variant * 2);
    const outerNodes = [];
    for (let i = 0; i < count; i++) {
      const angle = (i * 2 * Math.PI) / count - Math.PI / 2;
      const x1 = (60 + 43 * Math.cos(angle)).toFixed(1);
      const y1 = (60 + 43 * Math.sin(angle)).toFixed(1);
      if (variant % 2 === 0) {
        // Glowing spark dots around the ring
        outerNodes.push(`<circle class="manifest-spark-mote" cx="${x1}" cy="${y1}" r="${i % 2 === 0 ? '2.2' : '1.3'}" style="fill:${pal.accent}" />`);
      } else {
        // Radial rune ticks pointing inward
        const x2 = (60 + 49 * Math.cos(angle)).toFixed(1);
        const y2 = (60 + 49 * Math.sin(angle)).toFixed(1);
        outerNodes.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${pal.ring}" stroke-width="1.3" stroke-opacity="0.82" />`);
      }
    }

    // Choose a distinct sacred geometry middle frame and center sigil per variant
    let middleGeometry = '';
    let centerSigil = '';

    if (variant === 0) {
      // Variant 0: Hexagram Star & 4-Point Compass Rose
      middleGeometry = `
        <polygon points="60,28 87,75 33,75" class="manifest-sigil-frame" style="stroke:${pal.accent}" />
        <polygon points="60,92 87,45 33,45" class="manifest-sigil-frame" style="stroke:${pal.accent}" />`;
      centerSigil = `
        <path d="M60 46 L64 56 L74 60 L64 64 L60 74 L56 64 L46 60 L56 56 Z" style="fill:${pal.ring}" />
        <circle cx="60" cy="60" r="3.5" style="fill:${pal.gem}" />`;
    } else if (variant === 1) {
      // Variant 1: Rotated Twin Squares (Octagram) & All-Seeing Eye
      middleGeometry = `
        <rect x="38" y="38" width="44" height="44" class="manifest-sigil-frame" style="stroke:${pal.accent}" />
        <rect x="38" y="38" width="44" height="44" transform="rotate(45 60 60)" class="manifest-sigil-frame" style="stroke:${pal.dash}" />`;
      centerSigil = `
        <path d="M44 60 Q60 46 76 60 Q60 74 44 60 Z" fill="none" stroke="${pal.ring}" stroke-width="1.6" />
        <circle cx="60" cy="60" r="4.8" style="fill:${pal.gem}" />`;
    } else if (variant === 2) {
      // Variant 2: Triple Lunar Crescents & Sunburst Core
      middleGeometry = `
        <circle cx="60" cy="43" r="14" fill="none" stroke="${pal.accent}" stroke-width="1.2" />
        <circle cx="45" cy="69" r="14" fill="none" stroke="${pal.accent}" stroke-width="1.2" />
        <circle cx="75" cy="69" r="14" fill="none" stroke="${pal.accent}" stroke-width="1.2" />`;
      centerSigil = `
        <circle cx="60" cy="60" r="9" fill="none" stroke="${pal.ring}" stroke-width="1.5" />
        <circle cx="60" cy="60" r="4" style="fill:${pal.gem}" />`;
    } else if (variant === 3) {
      // Variant 3: Arcane Diamond Lattice & Binding Cross
      middleGeometry = `
        <polygon points="60,25 95,60 60,95 25,60" class="manifest-sigil-frame" style="stroke:${pal.accent}" />
        <line x1="60" y1="25" x2="60" y2="95" stroke="${pal.dash}" stroke-width="1.1" />
        <line x1="25" y1="60" x2="95" y2="60" stroke="${pal.dash}" stroke-width="1.1" />`;
      centerSigil = `
        <polygon points="60,48 72,60 60,72 48,60" style="fill:${pal.ring}" />
        <circle cx="60" cy="60" r="3.2" style="fill:${pal.gem}" />`;
    } else if (variant === 4) {
      // Variant 4: Pentagram Ward & Inner Chalice Triangle
      middleGeometry = `
        <polygon points="60,26 80,88 28,49 92,49 40,88" fill="none" stroke="${pal.accent}" stroke-width="1.25" stroke-linejoin="round" />`;
      centerSigil = `
        <polygon points="60,69 50,52 70,52" style="fill:${pal.ring}" />
        <circle cx="60" cy="58" r="2.8" style="fill:${pal.gem}" />`;
    } else {
      // Variant 5: Concentric Astrolabe Rings & 6-Ray Starburst
      middleGeometry = `
        <circle cx="60" cy="60" r="35" fill="none" stroke="${pal.accent}" stroke-width="1.2" stroke-dasharray="8 4" />
        <circle cx="60" cy="60" r="26" fill="none" stroke="${pal.dash}" stroke-width="1.2" />
        <line x1="36" y1="46" x2="84" y2="74" stroke="${pal.accent}" stroke-width="1" />
        <line x1="84" y1="46" x2="36" y2="74" stroke="${pal.accent}" stroke-width="1" />`;
      centerSigil = `
        <circle cx="60" cy="60" r="7.5" fill="none" stroke="${pal.ring}" stroke-width="1.6" />
        <circle cx="60" cy="60" r="3.5" style="fill:${pal.gem}" />`;
    }

    // Assemble the layered animated SVG seal
    return `
      <div class="arcane-manifestation${reduced ? ' reduced-motion' : ''}" data-manifest-seed="${seed}" data-seal-variant="${variant}" aria-hidden="true">
        <div class="manifest-bloom" style="background: radial-gradient(circle, ${pal.glow} 0%, transparent 74%);"></div>
        <svg class="manifest-svg" viewBox="0 0 120 120">
          <defs>
            <radialGradient id="${uid}_aura" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stop-color="${pal.ring}" stop-opacity="0.32" />
              <stop offset="100%" stop-color="${pal.dash}" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="60" r="56" fill="url(#${uid}_aura)" class="manifest-layer-pulse-slow" />
          <g class="manifest-ring-outer">
            <circle cx="60" cy="60" r="51" class="manifest-ring-line" style="stroke:${pal.ring}" />
            <circle cx="60" cy="60" r="43" class="manifest-ring-dashed" style="stroke:${pal.dash}" />
            ${outerNodes.join('')}
          </g>
          <g class="manifest-ring-inner">
            <circle cx="60" cy="60" r="33" class="manifest-ring-line" style="stroke:${pal.ring}" />
            ${middleGeometry}
          </g>
          <g class="manifest-core-sigil">
            <circle cx="60" cy="60" r="16" class="manifest-core-disc" style="stroke:${pal.dash}" />
            ${centerSigil}
          </g>
        </svg>
      </div>`;
  }

  global.CaseFlowOracle = {
    personalities: PERSONALITIES,
    analyzePerformance,
    forgeLiveProphecy,
    forgeProceduralSeal
  };
})(window);
