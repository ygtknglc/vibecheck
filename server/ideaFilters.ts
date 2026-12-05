export type IdeaMetadata={minutes:number;budget:number;minPeople:number;maxPeople:number;lovers?:boolean};
export const priceTier=(budget:number)=>budget<=100?'$':budget<=250?'$$':'$$$';
export function matchesIdeaFilters(idea:IdeaMetadata,filter:{duration?:string;budgetTier?:string;company?:string}){
 if(filter.duration==='short'&&(idea.minutes<60||idea.minutes>120))return false;
 if(filter.duration==='long'&&(idea.minutes<180||idea.minutes>240))return false;
 if(filter.budgetTier&&priceTier(idea.budget)!==filter.budgetTier)return false;
 if(filter.company==='lovers'&&!idea.lovers)return false;
 return true;
}
