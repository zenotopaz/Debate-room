import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, Search, Play, Volume2, Shield, Heart, Share2, Flame, User, ArrowUpRight, Copy, Check, Users, Sparkles } from 'lucide-react';
import { Participant, Team, Speech, CategoryKey, DEBATE_CATEGORIES } from '../types';

interface LeaderboardAndShowcaseProps {
  participants: Participant[];
  teams: Team[];
  speeches: Speech[];
  onToast: (msg: string, type: 'success' | 'info' | 'error') => void;
}

export default function LeaderboardAndShowcase({
  participants,
  teams,
  speeches,
  onToast
}: LeaderboardAndShowcaseProps) {
  const [activeTab, setActiveTab] = useState<'individual' | 'teams' | 'showcase'>('individual');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey | 'all'>('all');
  
  // Likes/star rating tracking for recordings
  const [speechLikes, setSpeechLikes] = useState<Record<string, number>>({
    's1': 48,
    's2': 34,
    's3': 89
  });
  
  // Clipboard copy state tracker
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleLike = (speechId: string) => {
    setSpeechLikes(prev => {
      const isAlreadyHas = prev[speechId] || 0;
      onToast("Fired up the podium speech! 🔥", "success");
      return {
        ...prev,
        [speechId]: isAlreadyHas + 1
      };
    });
  };

  const handleCopyLink = (speech: Speech) => {
    const text = `🎙️ Check out this performance: "${speech.title}" by ${speech.speakerName} on Zeno's Debate Room! Link: ${window.location.href}`;
    navigator.clipboard.writeText(text);
    setCopiedId(speech.id);
    onToast("Copied performance link to clipboard!", "success");
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Filter and Rank individual debaters
  const filteredParticipants = participants
    .filter(p => p.role === 'debater')
    .filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                 (p.bio && p.bio.toLowerCase().includes(searchQuery.toLowerCase())))
    .sort((a, b) => b.points - a.points);

  // Filter and Rank teams of three
  const rankedTeams = [...teams].sort((a, b) => b.totalPoints - a.totalPoints);

  // Filter past speeches show list
  const filteredSpeeches = speeches
    .filter(s => {
      if (selectedCategory === 'all') return true;
      // map speech categories
      const findSpeaker = participants.find(p => p.id === s.speakerId);
      return findSpeaker?.category === selectedCategory;
    })
    .filter(s => s.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                 s.speakerName.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <div className="space-y-6" id="lead-showcase-center">
      
      {/* Tab Navigation header */}
      <div className="flex bg-slate-950 p-1.5 rounded-2xl border border-slate-800" id="tabs-deck">
        <button
          onClick={() => { setActiveTab('individual'); setSearchQuery(''); }}
          className={`flex-1 py-3 text-xs font-display font-semibold rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'individual' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'}`}
        >
          <Trophy className="w-4 h-4" />
          Individual Debaters
        </button>
        <button
          onClick={() => { setActiveTab('teams'); setSearchQuery(''); }}
          className={`flex-1 py-3 text-xs font-display font-semibold rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'teams' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'}`}
        >
          <Users className="w-4 h-4" />
          Triple Teams (3v3)
        </button>
        <button
          onClick={() => { setActiveTab('showcase'); setSearchQuery(''); }}
          className={`flex-1 py-3 text-xs font-display font-semibold rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'showcase' ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'}`}
        >
          <Flame className="w-4 h-4" />
          Performance Showcase
        </button>
      </div>

      {activeTab === 'individual' && (
        <div className="space-y-4" id="individual-scores">
          {/* Header controls */}
          <div className="flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center">
            <div>
              <h3 className="text-xl font-display font-bold text-white">Debater Leaderboard</h3>
              <p className="text-xs text-slate-400 mt-0.5">Global rankings of independent speakers, poets, and collegiate debaters in Zeno's league.</p>
            </div>
            
            {/* Search Input bar */}
            <div className="relative w-full md:w-64">
              <span className="absolute left-3.5 top-2.5 text-slate-500">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Search candidates..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-amber-500/50"
              />
            </div>
          </div>

          {/* Leaderboard list grid */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden" id="leader-scroller-box">
            <div className="p-4 bg-slate-950 border-b border-slate-850 grid grid-cols-12 text-xs font-mono font-bold text-slate-400">
              <div className="col-span-2 md:col-span-1">RANK</div>
              <div className="col-span-6 md:col-span-5">DEBATER MEMBER</div>
              <div className="col-span-4 md:col-span-3">CATEGORY</div>
              <div className="col-span-2 text-right">POINTS</div>
            </div>

            <div className="divide-y divide-slate-800/60 max-h-[480px] overflow-y-auto">
              {filteredParticipants.length > 0 ? (
                filteredParticipants.map((p, idx) => {
                  const isTopThree = idx < 3;
                  const scoreMultiplier = p.wins && p.losses ? p.wins + p.losses : 0;
                  
                  return (
                    <div 
                      key={p.id}
                      className="p-4 grid grid-cols-12 items-center text-sm hover:bg-slate-850/50 transition-colors"
                    >
                      {/* Rank Spot */}
                      <div className="col-span-2 md:col-span-1 flex items-center">
                        {isTopThree ? (
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                            idx === 0 ? 'bg-amber-400 text-slate-950 font-display' :
                            idx === 1 ? 'bg-slate-300 text-slate-950 font-display' :
                            'bg-amber-700 text-white font-display'
                          }`}>
                            {idx + 1}
                          </span>
                        ) : (
                          <span className="text-xs font-mono text-slate-500 pl-2">{idx + 1}</span>
                        )}
                      </div>

                      {/* Profile details */}
                      <div className="col-span-6 md:col-span-5 flex items-center gap-3 pr-2">
                        <div className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${p.avatarColor || 'from-amber-400 to-orange-500'} flex items-center justify-center text-slate-950 font-bold shrink-0 text-sm`}>
                          {p.name.split(' ').map(n=>n[0]).join('').substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-semibold text-white truncate flex items-center gap-1.5">
                            {p.name}
                            {p.id === 'p1' && <Sparkles className="w-3.5 h-3.5 text-amber-400 inline" />}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">{p.bio || 'Young debater seeking logical heights.'}</p>
                        </div>
                      </div>

                      {/* Main Category Category */}
                      <div className="col-span-4 md:col-span-3">
                        <span className="px-2.5 py-1 bg-slate-950 text-slate-400 text-xs font-mono rounded-lg border border-slate-850 truncate inline-block max-w-full">
                          {p.category === 'collegiate_debate' ? '3v3 Parliamentary' :
                           p.category === 'public_speaking' ? 'Persuasive Oratory' : 'Street Poetry'}
                        </span>
                      </div>

                      {/* Points / Record */}
                      <div className="col-span-2 text-right flex flex-col items-end">
                        <span className="font-mono text-amber-400 font-bold">{p.points}</span>
                        <span className="text-[10px] text-slate-500 font-mono mt-0.5" title="Matches Won/Lost">
                          {p.wins || 0}W - {p.losses || 0}L
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-slate-500 text-xs">
                  No registered debaters match your search criteria.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'teams' && (
        <div className="space-y-4" id="teams-leaderboard">
          <div>
            <h3 className="text-xl font-display font-bold text-white">Triple Teams Rankings (3v3 Arena)</h3>
            <p className="text-xs text-slate-400 mt-0.5">A debate team consists of exactly 3 registered players. Matches are played live 3v3.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="teams-grid">
            {rankedTeams.map((team, idx) => {
              // Retrieve team member avatars
              const members = team.memberIds.map(mid => participants.find(p => p.id === mid)).filter(Boolean) as Participant[];
              
              return (
                <div 
                  key={team.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between hover:border-amber-500/30 transition-all shadow-md"
                >
                  {/* Top neon strip */}
                  <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${idx === 0 ? 'from-amber-400 to-amber-500' : 'from-slate-700 to-slate-800'}`} />
                  
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs font-display">
                          #{idx + 1}
                        </span>
                        <h4 className="font-display font-bold text-lg text-white">{team.name}</h4>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-mono font-bold text-amber-400">{team.totalPoints}</div>
                        <div className="text-[10px] text-slate-500 font-mono">CUMULATIVE SCORE</div>
                      </div>
                    </div>

                    {/* Team Members List */}
                    <div className="space-y-2 mt-2 bg-black/30 p-3 rounded-xl border border-slate-850">
                      <div className="text-[10px] text-slate-500 uppercase tracking-widest font-mono font-bold mb-1">Squad Members (3 Pax)</div>
                      <div className="space-y-1.5">
                        {members.map((member) => (
                          <div key={member.id} className="flex items-center gap-2 text-xs">
                            <span className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${member.avatarColor}`} />
                            <span className="font-medium text-slate-200">{member.name}</span>
                            <span className="text-[10px] text-slate-500 font-mono italic">({member.points} pts)</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Wins Summary footer details */}
                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex justify-between items-center">
                    <span className="text-xs text-slate-400 font-mono">
                      League Ratio: <strong className="text-emerald-400">{team.wins}W</strong> / <strong className="text-rose-400">{team.losses}L</strong>
                    </span>
                    <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 text-[11px] font-mono rounded-lg border border-amber-500/20">
                      Win rate: {Math.round((team.wins / (team.wins + team.losses || 1)) * 100)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'showcase' && (
        <div className="space-y-4" id="performance-showcase">
          {/* Controls row */}
          <div className="flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center">
            <div>
              <h3 className="text-xl font-display font-bold text-white">Live Performance Showcase</h3>
              <p className="text-xs text-slate-400 mt-0.5">Listen to original recordings, slam poems, and epic debate speeches saved on our cloud node.</p>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as any)}
                className="bg-slate-900 border border-slate-800 text-xs px-3 py-2 rounded-xl text-slate-200 outline-none"
              >
                <option value="all">All Category Areas</option>
                <option value="collegiate_debate">3v3 Collegiate Debate</option>
                <option value="public_speaking">Persuasive Oratory</option>
                <option value="poetry_slam">Poetry Slam</option>
              </select>
              
              <div className="relative">
                <span className="absolute left-3 top-2 text-slate-500">
                  <Search className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Filter recordings..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-4 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none w-full sm:w-48"
                />
              </div>
            </div>
          </div>

          {/* Grid list of performances */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6" id="showcase-grid-list">
            {filteredSpeeches.length > 0 ? (
              filteredSpeeches.map((sp) => {
                const author = participants.find(p => p.id === sp.speakerId);
                const isCopied = copiedId === sp.id;
                
                return (
                  <div 
                    key={sp.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between hover:border-slate-700 transition-all group"
                  >
                    <div>
                      {/* Sub header info */}
                      <div className="flex justify-between items-center mb-3">
                        <span className={`px-2 py-0.5 text-[10px] uppercase font-semibold font-mono rounded ${
                          sp.teamSide === 'proposition' ? 'bg-amber-500/10 text-amber-400' :
                          sp.teamSide === 'opposition' ? 'bg-rose-500/10 text-rose-500' : 'bg-fuchsia-500/10 text-fuchsia-400'
                        }`}>
                          {sp.teamSide ? `${sp.teamSide.substring(0, 4)}` : 'SOLO SPEECH'}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {Math.floor(sp.durationSeconds / 60)}m {sp.durationSeconds % 60}s
                        </span>
                      </div>

                      {/* Performance title */}
                      <h4 className="font-display font-bold text-white text-base leading-snug group-hover:text-amber-400 transition-colors mb-1.5">
                        “{sp.title}”
                      </h4>

                      {/* Author */}
                      <p className="text-xs text-slate-400 mb-4 flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full bg-gradient-to-r ${author?.avatarColor || 'from-amber-400 to-orange-500'}`} />
                        By <strong className="text-slate-200 font-medium">{sp.speakerName}</strong>
                      </p>

                      {/* Mini Transcript */}
                      <div className="bg-black/40 border border-slate-850 p-3 rounded-xl mb-4">
                        <p className="text-xs text-slate-400 italic line-clamp-3 leading-relaxed">
                          "{sp.transcript}"
                        </p>
                      </div>
                    </div>

                    {/* Footer speech actions & playback emulator */}
                    <div className="space-y-3 pt-3 border-t border-slate-800/80">
                      
                      {/* Audio playback mock / real */}
                      {sp.audioUrl ? (
                        <div className="bg-slate-950 p-1.5 rounded-lg border border-slate-800">
                          <audio src={sp.audioUrl} controls className="w-full text-xs h-7" />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-950 p-2 rounded-lg border border-slate-800">
                          <Volume2 className="w-4 h-4 text-slate-500 shrink-0" />
                          <span className="font-mono text-[10px] text-slate-400">No audio recording attached • Transcript archived</span>
                        </div>
                      )}

                      <div className="flex justify-between items-center">
                        {/* Fires stars */}
                        <button
                          onClick={() => handleLike(sp.id)}
                          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-rose-400 transition-colors"
                        >
                          <Flame className="w-4 h-4 fill-rose-500/10 hover:fill-rose-500 text-rose-500" />
                          <span className="font-mono text-xs">{speechLikes[sp.id] || 0} hot rating</span>
                        </button>

                        <div className="flex gap-1">
                          {/* Copy link */}
                          <button
                            onClick={() => handleCopyLink(sp)}
                            className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors"
                            title="Copy Speech Link"
                          >
                            {isCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                    </div>
                  </div>
                );
              })
            ) : (
              <div className="col-span-full py-12 text-center text-slate-500 text-xs">
                No performances match your current category filters. Use the admin panel to record some or run a debate!
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
