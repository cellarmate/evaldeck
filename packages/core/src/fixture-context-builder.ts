/**
 * Fixture-based Context Builder
 * Mimics real app context building but uses fixtures instead of DB queries
 */

export class FixtureContextBuilder {
  constructor(private fixtures: Record<string, any>) {}

  /**
   * Build context from fixtures (mimics ContextBuilder.fetchFullContext)
   */
  buildFullContext(): { narrative: string; structured: string; raw: any } {
    const profile = this.fixtures.user || null;
    const cellar = this.fixtures.cellar || { wines: [], totalWines: 0, totalBottles: 0, totalValue: 0 };
    const consumption = this.fixtures.consumptions || { consumptions: [], totalConsumed: 0 };
    const taste = this.fixtures.user?.taste_profile || this.buildDefaultTasteProfile();

    return this.formatContext({ profile, cellar, consumption, taste });
  }

  /**
   * Format context exactly as the real ContextBuilder does
   */
  private formatContext({ profile, cellar, consumption, taste }: any) {
    const narrative = this.buildNarrativeContext({ profile, cellar, consumption, taste });

    const structured = {
      user: profile,
      cellar: {
        summary: {
          totalWines: cellar.wines?.length || cellar.summary?.total_wines || 0,
          totalBottles: cellar.summary?.total_bottles || cellar.wines?.reduce((sum: number, w: any) => sum + (w.quantity || 0), 0) || 0,
          totalValue: cellar.summary?.total_value || cellar.wines?.reduce((sum: number, w: any) => sum + ((w.price || w.msrp || 0) * (w.quantity || 0)), 0) || 0,
        },
        wines: (cellar.wines || []).map((wine: any) => ({
          id: wine.id,
          producer: wine.producer,
          wine_name: wine.wine_name,
          vintage: wine.vintage,
          quantity: wine.quantity,
          type: wine.type,
          region: wine.region,
          country: wine.country,
        })),
      },
      consumption: {
        recent: (consumption.consumptions || []).slice(0, 10),
        stats: {
          totalConsumed: consumption.stats?.total_consumed || consumption.consumptions?.length || 0,
          averageRating: consumption.stats?.avg_rating || this.calculateAverageRating(consumption.consumptions || []),
          favorites: this.extractFavorites(consumption.consumptions || []),
        },
      },
      tasteProfile: taste,
    };

    return {
      narrative,
      structured: JSON.stringify(structured, null, 2),
      raw: { profile, cellar, consumption, taste },
    };
  }

  /**
   * Build cache-optimized prompt structure
   * @param fixturesPosition - 'before' to add fixtures before system prompt, 'after' to add after (default: 'after')
   */
  buildCacheOptimizedPrompt(
    systemPrompt: string,
    userContext: any,
    sessionContext?: string | null,
    fixturesPosition: 'before' | 'after' = 'after'
  ): string {
    const parts: string[] = [];

    // Build fixture context sections
    const fixtureContextParts: string[] = [];

    // SEMI-STATIC CONTENT (taste profile)
    if (userContext?.raw?.taste) {
      const tasteSection = this.formatTasteProfileForCache(userContext.raw.taste);
      if (tasteSection) {
        fixtureContextParts.push('\n\n### USER TASTE PROFILE (Semi-Static):\n' + tasteSection);
      }
    }

    // DYNAMIC CONTENT (cellar data)
    if (userContext?.structured) {
      fixtureContextParts.push('\n\n### CURRENT WINE COLLECTION (Dynamic):\n' + userContext.structured);
    }

    // User narrative
    if (userContext?.narrative) {
      fixtureContextParts.push('\n\n### USER CONTEXT (Dynamic):\n' + userContext.narrative);
    }

    // Session context
    if (sessionContext) {
      fixtureContextParts.push('\n\n### SESSION CONTEXT (Most Dynamic):\n' + sessionContext);
    }

    // Assemble final prompt based on position preference
    if (fixturesPosition === 'before') {
      // Fixtures BEFORE system prompt
      parts.push(...fixtureContextParts);
      parts.push('\n\n### SYSTEM INSTRUCTIONS:\n' + systemPrompt);
    } else {
      // Fixtures AFTER system prompt (default)
      parts.push(systemPrompt);
      parts.push(...fixtureContextParts);
    }

    return parts.join('');
  }

  /**
   * Build narrative context
   */
  private buildNarrativeContext({ profile, cellar, consumption, taste }: any): string {
    const parts: string[] = [];

    if (profile) {
      const memberSince = profile.created_at || profile.memberSince;
      parts.push(`
## USER PROFILE
User ${profile.id || profile.name} has been a member since ${new Date(memberSince).toLocaleDateString()}.`);
    }

    const totalWines = cellar.wines?.length || cellar.summary?.total_wines || 0;
    const totalBottles = cellar.summary?.total_bottles || cellar.wines?.reduce((sum: number, w: any) => sum + (w.quantity || 0), 0) || 0;
    const totalValue = cellar.summary?.total_value || cellar.wines?.reduce((sum: number, w: any) => sum + ((w.price || w.msrp || 0) * (w.quantity || 0)), 0) || 0;

    if (totalWines > 0) {
      parts.push(`
## CELLAR OVERVIEW
The user currently has ${totalWines} unique wines in their cellar with a total of ${totalBottles} bottles.
Estimated total value: $${totalValue.toFixed(2)}.`);

      const typeBreakdown = this.getWineTypeBreakdown(cellar.wines || []);
      if (Object.keys(typeBreakdown).length > 0) {
        const typeList = Object.entries(typeBreakdown)
          .map(([type, count]) => `${type}: ${count}`)
          .join(', ');
        parts.push(`Wine types: ${typeList}`);
      }
    }

    const consumptions = consumption.consumptions || [];
    if (consumptions.length > 0) {
      parts.push(`
## CONSUMPTION HISTORY
The user has recorded ${consumptions.length} wine tastings.`);

      const avgRating = consumption.stats?.avg_rating || this.calculateAverageRating(consumptions);
      if (avgRating) {
        parts.push(`Average rating: ${avgRating.toFixed(1)}/5`);
      }

      const favorites = this.extractFavorites(consumptions);
      if (favorites.length > 0) {
        parts.push(`Recent favorites: ${favorites.join(', ')}`);
      }
    }

    if (taste) {
      parts.push(`
## TASTE PROFILE`);

      if (taste.budgetRange || taste.price_range) {
        const budgetMap: Record<string, string> = {
          'sub20': 'Under $20',
          '20_35': '$20-35',
          '35_60': '$35-60',
          '60_100': '$60-100',
          '100_plus': 'Over $100',
        };
        const range = taste.budgetRange || `${taste.price_range?.min}_${taste.price_range?.max}`;
        parts.push(`Preferred budget: ${budgetMap[range] || range}`);
      }

      if (taste.adventurousness !== undefined) {
        const level = taste.adventurousness < 0.3 ? 'conservative' :
                      taste.adventurousness < 0.7 ? 'moderate' : 'adventurous';
        parts.push(`Adventurousness: ${level} (${(taste.adventurousness * 10).toFixed(1)}/10)`);
      }

      if (taste.preferredRegions?.length || taste.favorite_regions?.length) {
        const regions = taste.preferredRegions || taste.favorite_regions;
        parts.push(`Preferred regions: ${regions.join(', ')}`);
      }

      if (taste.preferredGrapes?.length || taste.favorite_grapes?.length) {
        const grapes = taste.preferredGrapes || taste.favorite_grapes;
        parts.push(`Preferred grapes: ${grapes.join(', ')}`);
      }
    }

    return parts.join('\n');
  }

  /**
   * Format taste profile for cache
   */
  private formatTasteProfileForCache(taste: any): string | null {
    if (!taste) return null;

    const parts: string[] = [];

    if (taste.budgetRange || taste.price_range) {
      const budgetMap: Record<string, string> = {
        'sub20': 'Under $20',
        '20_35': '$20-35',
        '35_60': '$35-60',
        '60_100': '$60-100',
        '100_plus': 'Over $100',
      };
      const range = taste.budgetRange || `${taste.price_range?.min}_${taste.price_range?.max}`;
      parts.push(`Budget preference: ${budgetMap[range] || range}`);
    }

    if (taste.adventurousness !== undefined) {
      const level = taste.adventurousness < 0.3 ? 'conservative' :
                    taste.adventurousness < 0.7 ? 'moderate' : 'adventurous';
      parts.push(`Adventurousness: ${level} (${(taste.adventurousness * 10).toFixed(1)}/10)`);
    }

    if (taste.preferredRegions?.length || taste.favorite_regions?.length) {
      const regions = taste.preferredRegions || taste.favorite_regions;
      parts.push(`Preferred regions: ${regions.join(', ')}`);
    }

    if (taste.preferredGrapes?.length || taste.favorite_grapes?.length) {
      const grapes = taste.preferredGrapes || taste.favorite_grapes;
      parts.push(`Preferred grapes: ${grapes.join(', ')}`);
    }

    return parts.join('\n');
  }

  private calculateAverageRating(consumptions: any[]): number | null {
    const ratings = consumptions.filter(c => c.rating).map(c => c.rating);
    if (ratings.length === 0) return null;
    return ratings.reduce((a, b) => a + b, 0) / ratings.length;
  }

  private extractFavorites(consumptions: any[]): string[] {
    return consumptions
      .filter(c => c.rating && c.rating >= 4)
      .slice(0, 3)
      .map(c => `${c.producer || c.wine_name} ${c.vintage || 'NV'}`);
  }

  private getWineTypeBreakdown(wines: any[]): Record<string, number> {
    const breakdown: Record<string, number> = {};
    wines.forEach(wine => {
      const type = wine.type || 'Unknown';
      breakdown[type] = (breakdown[type] || 0) + 1;
    });
    return breakdown;
  }

  private buildDefaultTasteProfile() {
    return {
      budgetRange: '20_35',
      adventurousness: 0.5,
      preferredRegions: [],
      preferredGrapes: [],
      dislikes: [],
    };
  }
}
