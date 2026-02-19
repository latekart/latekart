
import React from 'react';
import { MOON_ICON, APP_NAME } from '../constants.tsx';

interface NavbarProps {
  userName: string;
  onLogout?: () => void;
  rightElement?: React.ReactNode;
}

export const Navbar: React.FC<NavbarProps> = ({ userName, onLogout, rightElement }) => {
  return (
    <nav className="sticky top-0 z-50 bg-black/80 backdrop-blur-md border-b border-white/5 py-3 px-4 md:px-8 flex justify-between items-center min-h-[64px]">
      <div className="flex items-center space-x-2 flex-shrink-0">
        {MOON_ICON}
        <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-white to-gray-500 bg-clip-text text-transparent">
          {APP_NAME}
        </span>
      </div>
      <div className="flex items-center space-x-3 md:space-x-4 overflow-hidden">
        {rightElement && <div className="flex-shrink-0">{rightElement}</div>}
        <div className="hidden lg:block text-sm text-gray-400 flex-shrink-0">
          Hi, <span className="text-white font-medium">{userName.split('@')[0]}</span>
        </div>
        {onLogout && (
          <button 
            onClick={onLogout}
            className="text-[10px] md:text-xs uppercase tracking-widest text-gray-500 hover:text-red-400 transition-colors flex-shrink-0 font-black"
          >
            Logout
          </button>
        )}
      </div>
    </nav>
  );
};

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = "" }) => (
  <div className={`bg-[#0A0A0A] border border-white/5 rounded-2xl p-6 carved-shadow ${className}`}>
    {children}
  </div>
);

export const Button: React.FC<{ 
  children: React.ReactNode; 
  onClick?: () => void; 
  className?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  type?: 'button' | 'submit';
}> = ({ children, onClick, className = "", variant = 'primary', disabled = false, type = 'button' }) => {
  const variants = {
    primary: "bg-white text-black hover:bg-gray-200",
    secondary: "bg-[#111111] text-white border border-white/10 hover:border-white/20",
    danger: "bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20",
    ghost: "bg-transparent text-gray-400 hover:text-white"
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`px-4 py-2 rounded-xl font-medium transition-all active:scale-95 disabled:opacity-50 disabled:active:scale-100 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
};
