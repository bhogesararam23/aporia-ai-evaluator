import type { RouteDefinition } from '../http/types.ts';
import { homeRoutes } from './home.ts';
import { staticRoutes } from './static.ts';
import { projectRoutes } from './projects.ts';
import { claimRoutes } from './claims.ts';
import { sourceReviewRoutes } from './sourceReview.ts';
import { sourceRoutes } from './sources.ts';
import { querySetRoutes } from './querySets.ts';
import { runRoutes } from './runs.ts';
import { disputeRoutes } from './disputes.ts';
import { citationRoutes } from './citations.ts';
import { answerClaimRoutes } from './answerClaims.ts';
import { findingRoutes } from './findings.ts';
import { auditRoutes } from './audits.ts';
import { sitePolicyRoutes } from './sitePolicy.ts';
import { reportShareRoutes } from './reportShare.ts';
import { searchRoutes } from './search.ts';
import { trendRoutes } from './trends.ts';
import { reportRoutes } from './reports.ts';
import { achievementRoutes } from './achievements.ts';

export const routes: RouteDefinition[] = [
  ...homeRoutes,
  ...projectRoutes,
  ...claimRoutes,
  ...sourceRoutes,
  ...sourceReviewRoutes,
  ...querySetRoutes,
  ...runRoutes,
  ...answerClaimRoutes,
  ...citationRoutes,
  ...disputeRoutes,
  ...findingRoutes,
  ...auditRoutes,
  ...sitePolicyRoutes,
  ...searchRoutes,
  ...trendRoutes,
  ...reportRoutes,
  ...reportShareRoutes,
  ...achievementRoutes,
  ...staticRoutes,
];
