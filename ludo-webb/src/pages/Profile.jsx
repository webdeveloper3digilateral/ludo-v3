import { useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from "react";
import axios from "axios";

export default function Profile() {
  const location = useLocation();
  const navigate = useNavigate();
  const { userData } = location.state || {};
  const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";
  const [lastMatches, setLastMatches] = useState([]);

  useEffect(() => {
    if (userData?.flmId) {
      fetchLastMatches();
    }
  }, [userData]);

  const fetchLastMatches = async () => {
    try {
      const res = await axios.post(
        `${BASE_URL}/api/flm/lastFiveMatches`,
        { flmId: userData.flmId }
      );
      if (res.data.success) {
        setLastMatches(res.data.data || []);
      }
    } catch (error) {
      console.error("Error fetching previous matches:", error);
    }
  };

  if (!userData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-green-50 via-yellow-50 to-blue-50">
        <div className="text-center">
          <p className="text-red-500">No user data available</p>
          <button 
            onClick={() => navigate('/')}
            className="mt-4 bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600"
          >
            Back to Profile
          </button>
        </div>
      </div>
    );
  }

  const gameStats = [
    { label: 'Points', value: userData.points, icon: '⭐', color: 'text-yellow-600' },
    { label: 'Diamonds', value: userData.diamonds, icon: '💎', color: 'text-blue-600' },
    { label: 'Dice Rolls', value: userData.currentDiceRollBalance, icon: '🎯', color: 'text-indigo-600' },
    { label: 'Total Moves', value: userData.moves, icon: '👣', color: 'text-green-600' },
  ];
  
  const balanceStats = [
    { label: 'Kills', value: userData.kills, icon: '🔫', color: 'text-red-600' },
    { label: 'Moves Lost', value: userData.currentMoveBalance, icon: '🔄', color: 'text-purple-600' },
    { label: 'Dice Rolled', value: userData.diceRolled, icon: '🎲', color: 'text-orange-600' },
  ];

  // Colors for match rows
  const rowColor = {
    1: "bg-green-100 border-green-500",
    2: "bg-blue-100 border-blue-500",
    3: "bg-yellow-100 border-yellow-500",
    4: "bg-red-100 border-red-500",
    null: "bg-gray-100 border-gray-400"
  };

  return (
    <div className="h-[50vh] max-h-80 bg-linear-to-br from-blue-50 via-purple-50 to-pink-50 p-2">

      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <button 
          onClick={() => navigate('/home')}
          className="bg-white/80 backdrop-blur-sm px-2 py-1 rounded-lg text-xs font-medium text-gray-700 shadow-sm hover:shadow-md transition-all duration-200 flex items-center gap-1"
        >
          <span>←</span>
          Back
        </button>
        <div className="text-xs text-gray-500 bg-white/60 px-2 py-1 rounded-full">
          {userData.status === 'Active' ? '🟢 Active' : '🔴 NotActive'}
        </div>
      </div>

      {/* Profile Card */}
      <div className="bg-white rounded-2xl shadow-lg p-3 mb-2 border border-gray-100">
        <div className="flex items-center gap-3 mb-2">
          <div className="relative">
            <img
              src="/profile.jpg"
              alt="profile"
              className="w-12 h-12 rounded-xl border-2 border-blue-300 shadow-md object-cover"
            />
            <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-400 rounded-full border-2 border-white"></div>
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-sm text-gray-800 truncate">{userData.flmName}</h1>
            <p className="text-xs text-gray-600 truncate">{userData.flmId}</p>
            <p className="text-[10px] text-gray-500 truncate">{userData.hq} • {userData.zone}</p>
          </div>
        </div>

        {/* Quick Stats Row */}
        <div className="grid grid-cols-4 gap-1">
          {gameStats.map((stat, idx) => (
            <div key={idx} className="text-center bg-gray-200 rounded-lg p-1">
              <div className="text-xs font-bold text-gray-800">{stat.value}</div>
              <div className="text-[10px] text-gray-600 truncate">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Detailed Stats */}
      <div className="">
        <div className="bg-white/80 backdrop-blur-sm rounded-xl p-2 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            {balanceStats.map((stat, idx) => (
              <div key={idx} className="flex gap-2 items-center bg-gray-200 px-2 rounded">
                <span className="text-[10px] text-gray-600">{stat.label}:</span>
                <span className="text-[10px] font-semibold text-gray-800">
                  {stat.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 🔥 NEW SECTION: Previous 5 Matches */}
      <div className="mt-3">
        <h2 className="text-xs font-bold text-gray-700 mb-1">Previous 5 Matches</h2>

        <div className="space-y-1 overflow-y-auto pr-1">
          {lastMatches.map((match, idx) => {
            const position = match.winPosition ?? null;

            return (
              <div 
                key={idx}
                className={`p-2 rounded-lg border text-[10px] shadow-sm ${rowColor[position]}`}
              >
                <div className="flex justify-between">
                  <span className="font-bold text-gray-800">Board #{match.id}</span>
                  <span className="font-semibold">
                    {position === 1 && "🥇 1st"}
                    {position === 2 && "🥈 2nd"}
                    {position === 3 && "🥉 3rd"}
                    {position === 4 && "💀 Lost"}
                    {position === null && "⚪ Draw"}
                  </span>
                </div>

                <div className="flex gap-1 text-gray-600 mt-1">
                  <span>P1: {match.player1}</span>
                  <span>P2: {match.player2}</span>
                  {match.player3 && <span>P3: {match.player3}</span>}
                  {match.player4 && <span>P4: {match.player4}</span>}
                </div>

                <div className="text-gray-500 text-[9px] mt-0.5">
                  Ended: {new Date(match.endTime).toLocaleString("en-IN")}
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
