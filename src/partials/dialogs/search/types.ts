import type { ModuleKey } from '@/lib/crmTypes';

export interface SearchResultsItem {
  id: number;
  name: string;
  module: ModuleKey;
  sub: string;
}
