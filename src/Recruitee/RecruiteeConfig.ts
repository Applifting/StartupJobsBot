export interface RecruiteeConfig {
  accessToken: string;
  companyDomain: string;
  // Offer (ideally a talent pool) that receives candidates who cannot be matched to any offer
  fallbackOfferId?: number;
  // Accept a single clearly similar offer name when nothing matches exactly. On unless set to false.
  matchSimilarTitles?: boolean;
}
