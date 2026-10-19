/** Local render proof: real public poster components, illustrative data, no account/API access. */
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ImageResponse} from 'next/og';
import {TEAM_COLOUR} from '@campus-ball/shared/contract';
import {settledArrivalRating,ratingAdjustment} from '@campus-ball/shared/rating';
import {PodiumPoster} from '../src/og/PodiumPoster';
import {ResultPoster,resultPosterSize} from '../src/og/ResultPoster';
import {loadPodiumShirtSources} from '../src/og/podium-assets.server';
import {loadResultPosterCrestSources,resultPosterAppIcon,resultPosterBoldFont} from '../src/og/result-poster-assets.server';
import {selectPodiumPlayers,type PodiumCardData} from '../src/server/match/podium-card';
import type {ResultCardData} from '../src/server/match/result-card';
import type {PublicMatch} from '@campus-ball/shared/contract';
const output=process.env.LATENESS_EVIDENCE_DIR;
if(!output)throw new Error('Set LATENESS_EVIDENCE_DIR to a local evidence directory');
const kickoffAt=new Date('2026-10-20T21:00Z'),at=(min:number)=>new Date(kickoffAt.getTime()+min*60_000);
const late=ratingAdjustment(settledArrivalRating({kickoffAt,rawEngineScore:86.75,raterCount:4,checkedInAt:at(45),firstCommittedAt:at(-60),attendance:'late'}));
const walk=ratingAdjustment(settledArrivalRating({kickoffAt,rawEngineScore:85,raterCount:4,checkedInAt:at(20),firstCommittedAt:at(20),attendance:'present'}));
const fractional=ratingAdjustment(settledArrivalRating({kickoffAt,rawEngineScore:84,raterCount:9,checkedInAt:at(90),firstCommittedAt:at(-60),attendance:'late'}));
const podium:PodiumCardData={matchId:'lateness-review',version:'local-review',title:'Tuesday at Commons',matchup:'Riverside FC v Campus United',kickoffAt:kickoffAt.toISOString(),timezone:'America/New_York',venue:'Commons Field',score:{home:3,away:1,pending:false},source:'MVP vote',players:[
 {id:'a',name:'Marcus Hale',number:8,colour:'green',rank:1,source:'MVP vote',currentRating:81,dayRating:late.adjustedDayScore/10,adjustment:late},
 {id:'b',name:'Maya Brooks',number:30,colour:'white',rank:2,source:'Top rated',currentRating:79,dayRating:walk.adjustedDayScore/10,adjustment:walk},
 {id:'c',name:'Riley Chen',number:12,colour:'blue',rank:3,source:'Top rated',currentRating:77,dayRating:fractional.adjustedDayScore/10,adjustment:fractional},
]};
const match:PublicMatch={slug:'lateness-review',status:'settled',venueName:'Commons Field',venueArea:'Campus',kickoffAt:kickoffAt.toISOString(),timezone:'America/New_York',minPlayers:10,counts:{confirmed:16,guestsPending:0,expectedTurnout:16,checkedIn:16},guestSquadChoices:[],players:[],roles:[]};
const card:ResultCardData={id:'lateness-review',status:'settled',home:{name:'Riverside FC',crest:null},away:{name:'Campus United',crest:null},opponentName:null,result:null,score:{home:3,away:1,pending:false},playedCount:16,ratingsRevealed:true,mvp:{name:'Marcus Hale',score:Math.round(86.75-late.penalty*49/80),dayRating:late.adjustedDayScore/10,raterCount:4,voted:true,adjustment:late}};
async function main(){
 await mkdir(output!,{recursive:true});
 const [shirtSources,crestSources,appIconSrc,font]=await Promise.all([loadPodiumShirtSources(TEAM_COLOUR),loadResultPosterCrestSources([]),resultPosterAppIcon,resultPosterBoldFont]);
 for(const theme of ['dark','light'] as const){
  const poster=new ImageResponse(<PodiumPoster card={podium} theme={theme} shirtSources={shirtSources}/>,{width:1080,height:1040,fonts:[{name:'Inter',data:font,weight:700,style:'normal'}]});
  await writeFile(resolve(output!,`podium-${theme}.png`),Buffer.from(await poster.arrayBuffer()));
  const rated={...podium,...selectPodiumPlayers(podium.players.map(player=>({...player,raterCount:4,votes:0,visible:true})),false)};
  const ranked=new ImageResponse(<PodiumPoster card={rated} theme={theme} shirtSources={shirtSources}/>,{width:1080,height:1040,fonts:[{name:'Inter',data:font,weight:700,style:'normal'}]});
  await writeFile(resolve(output!,`podium-top-rated-${theme}.png`),Buffer.from(await ranked.arrayBuffer()));
  for(const format of ['feed','story'] as const){const result=new ImageResponse(<ResultPoster match={match} card={card} format={format} theme={theme} crestSources={crestSources} appIconSrc={appIconSrc} dayLabel="Tue, Oct 20" kickoffTime="5:00 PM"/>,{...resultPosterSize(format),fonts:[{name:'Inter',data:font,weight:700,style:'normal'}]});
   await writeFile(resolve(output!,`result-${format}-${theme}.png`),Buffer.from(await result.arrayBuffer()));}
 }
}
void main();
