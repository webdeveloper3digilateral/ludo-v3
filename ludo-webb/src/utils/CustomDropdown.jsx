import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
 
/**
 * Reusable Custom Dropdown Component
 *
 * @param {string} value - Currently selected value
 * @param {function} onChange - Callback when selection changes
 * @param {array} options - Array of {value, label} objects
 * @param {boolean} disabled - Whether dropdown is disabled
 * @param {string} placeholder - Placeholder text (also used as "all/none" option)
 * @param {boolean} loading - Loading state
 * @param {boolean} showPlaceholderOption - Whether to show placeholder as selectable option (default: true)
 * @param {string} className - Additional classes for the trigger button
 * @param {string} menuClassName - Additional classes for the dropdown menu
 * @param {string} position - Menu position: 'left' or 'right' (default: 'right')
 * @param {string} size - Size variant: 'sm', 'md', 'lg' (default: 'md')
 * @param {object} style - Inline styles for the wrapper div
 * @param {boolean} alignLeft - If true, aligns menu left edge with button left edge (default: false)
 */
const CustomDropdown = ({
  value,
  onChange,
  options = [],
  disabled = false,
  placeholder = "Select...",
  loading = false,
  showPlaceholderOption = true,
  className = "",
  menuClassName = "",
  position = "right",
  size = "md",
  style = {},
  alignLeft = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({
    top: 0,
    left: 0,
    width: 0,
  });
  const dropdownRef = useRef(null);
  const buttonRef = useRef(null);
 
  // Size variants
  const sizeClasses = {
    sm: "px-2 py-1 text-[10px] pr-6",
    md: "px-3 py-1.5 text-[12px] pr-8",
    lg: "px-4 py-2 text-sm pr-10",
  };
 
  // Calculate menu position when opened
  useEffect(() => {
    if (isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setMenuPosition({
        top: rect.bottom + window.scrollY + 4,
        left:
          position === "left"
            ? rect.left + window.scrollX
            : alignLeft
            ? rect.left + window.scrollX // Align left edge with button when alignLeft is true
            : rect.right + window.scrollX - 180, // Original right-aligned behavior
        width: alignLeft ? Math.max(rect.width, 180) : 180, // Use button width when alignLeft, otherwise fixed 180px
      });
    }
  }, [isOpen, position, alignLeft]);
 
  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      // Check if click is outside both the dropdown trigger and the menu
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        // Don't close if clicking inside the portal menu
        const portalMenu = document.querySelector("[data-dropdown-menu]");
        if (portalMenu && portalMenu.contains(event.target)) {
          return;
        }
        setIsOpen(false);
      }
    };
 
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);
 
  // Close on scroll
  useEffect(() => {
    const handleScroll = () => {
      if (isOpen) setIsOpen(false);
    };
 
    if (isOpen) {
      window.addEventListener("scroll", handleScroll, true);
      return () => window.removeEventListener("scroll", handleScroll, true);
    }
  }, [isOpen]);
 
  const handleSelect = (optionValue) => {
    onChange(optionValue);
    setIsOpen(false);
  };
 
  const selectedOption = options.find((opt) => opt.value === value);
  const displayText = selectedOption ? selectedOption.label : placeholder;
 
  return (
    <div
      className="relative inline-block w-full"
      ref={dropdownRef}
      style={style}
    >
      {/* Trigger Button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`
          rounded-full
           border-slate-200
          bg-white
          ${sizeClasses[size]}
          font-semibold
          text-slate-400
          shadow-sm
          transition-all duration-200
          hover:border-primary
          focus:border-primary
          focus:ring-2 focus:ring-primary/20
          focus:outline-none
          disabled:cursor-not-allowed
          disabled:opacity-60
          w-full
          text-left
          ${className}
        `}
      >
        {loading ? "Loading..." : displayText}
      </button>
 
      {/* Dropdown Arrow */}
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
        <svg
          className={`h-3 w-3 text-white transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </span>
 
      {/* Dropdown Menu - Rendered using Portal */}
      {isOpen &&
        !disabled &&
        createPortal(
          <div
            data-dropdown-menu
            style={{
              position: "absolute",
              top: `${menuPosition.top}px`,
              left: `${menuPosition.left}px`,
              minWidth: alignLeft ? `${menuPosition.width}px` : "180px",
              width: alignLeft ? `${menuPosition.width}px` : "180px",
              zIndex: 99999,
            }}
            className={`
            rounded-lg
            border border-slate-200
            bg-gradient-to-br
            from-[#1c3a82]
            to-[#000078]
            shadow-lg
            text-white
            py-1
            max-h-60
            overflow-y-auto
            ${menuClassName}
          `}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Placeholder Option (if enabled) */}
            {showPlaceholderOption && (
              <button
                type="button"
                onClick={() => handleSelect("")}
                className={`
                w-full text-left px-4 py-2
                text-[12px] font-medium
                transition-colors
                ${
                  value === ""
                    ? "bg-primary/10 text-primary"
                    : "text-white hover:bg-slate-50"
                }
              `}
              >
                {placeholder}
              </button>
            )}
 
            {/* Loading State */}
            {loading ? (
              <div className="px-4 py-2 text-[12px] text-white">
                Loading options...
              </div>
            ) : options.length === 0 ? (
              <div className="px-4 py-2 text-[12px] text-slate-500">
                No options available
              </div>
            ) : (
              // Options List
              options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleSelect(option.value)}
                  className={`
                  w-full text-left px-4 py-2
                  text-[12px] font-medium
                  transition-colors
                  ${
                    value === option.value
                      ? "bg-primary/10 text-primary"
                      : "text-white hover:bg-slate-50"
                  }
                `}
                >
                  {option.label}
                </button>
              ))
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
 
export default CustomDropdown;
 
 