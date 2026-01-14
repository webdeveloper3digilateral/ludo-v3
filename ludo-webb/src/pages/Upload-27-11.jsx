import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";

const specialityOptions = [
  { key: 'Anesthesiology', value: 'Anesthesiology' },
  { key: 'Cardiology', value: 'Cardiology' },
  { key: 'Critical Care', value: 'Critical Care' },
  { key: 'Dermatology', value: 'Dermatology' },
  { key: 'Diabetes', value: 'Diabetes' },
  { key: 'Emergency Medicine', value: 'Emergency Medicine' },
  { key: 'Endocrinology', value: 'Endocrinology' },
  { key: 'Gastroenterology', value: 'Gastroenterology' },
  { key: 'General Practice', value: 'General Practice' },
  { key: 'Gynecology', value: 'Gynecology' },
  { key: 'Hematology', value: 'Hematology' },
  { key: 'Internal Medicine', value: 'Internal Medicine' },
  { key: 'Multispeciality', value: 'Multispeciality' },
  { key: 'Nephrology', value: 'Nephrology' },
  { key: 'Neurology', value: 'Neurology' },
  { key: 'Obstetrics', value: 'Obstetrics' },
  { key: 'Oncology', value: 'Oncology' },
  { key: 'Ophthalmology', value: 'Ophthalmology' },
  { key: 'Orthopedics', value: 'Orthopedics' },
  { key: 'Otolaryngology', value: 'Otolaryngology' }, 
  { key: 'Pediatrics', value: 'Pediatrics' },
  { key: 'Pulmonology', value: 'Pulmonology' },
  { key: 'Rheumatology', value: 'Rheumatology' },
  { key: 'Surgery', value: 'Surgery' },
  { key: 'Urology', value: 'Urology' },
];

// Common fields that are shared across all activity types
const COMMON_FIELDS = [
  { fieldName: "drName", type: "string", required: true },
  { fieldName: "scCode", type: "string", required: true },
  { fieldName: "speciality", type: "string", required: false },
  { fieldName: "mobNo", type: "string", required: false },
];

const Upload = () => {
  const [user] = useState(() => {
    try {
      const stored =
        typeof globalThis.window !== "undefined"
          ? globalThis.localStorage.getItem("user")
          : null;
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [token] = useState(() => {
    try {
      return typeof globalThis.window !== "undefined"
        ? globalThis.localStorage.getItem("token")
        : null;
    } catch {
      return null;
    }
  });

  const [activityTypes, setActivityTypes] = useState([]);
  const [fetchingActivityTypes, setFetchingActivityTypes] = useState(false);
  const [selectedActivityType, setSelectedActivityType] = useState(null);
  const [values, setValues] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [brandOptions, setBrandOptions] = useState([]);
  const [fetchingBrands, setFetchingBrands] = useState(false);
  const [campOptions, setCampOptions] = useState([]);
  const [fetchingCamps, setFetchingCamps] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedCamp, setSelectedCamp] = useState(null);
  const fileInputRef = useRef(null);

  // Initialize form values based on selected activity type
  const initializeFormValues = (activityType) => {
    if (!activityType) return {};
    
    const initialValues = {
      uploadImage: null,
      drName: "",
      scCode: "",
      speciality: "",
      mobNo: "",
    };

    // Add activity-specific fields
    if (activityType.activitySpecificFields && Array.isArray(activityType.activitySpecificFields)) {
      activityType.activitySpecificFields.forEach((field) => {
        if (field.type === "number") {
          initialValues[field.fieldName] = "";
        } else {
          initialValues[field.fieldName] = "";
        }
      });
    }

    return initialValues;
  };

  // Fetch activity types
  useEffect(() => {
    let cancelled = false;

    const fetchActivityTypes = async () => {
      if (!token) return;
      try {
        setFetchingActivityTypes(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/activity-types?isActive=true`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const extracted = data?.data?.activityTypes || data?.activityTypes || [];
          setActivityTypes(extracted);
          
          // Set first activity type as default if available
          if (extracted.length > 0 && !selectedActivityType) {
            const firstType = extracted[0];
            setSelectedActivityType(firstType);
            setValues(initializeFormValues(firstType));
          }
        }
      } catch (error) {
        console.error("Failed to fetch activity types:", error);
        if (!cancelled) {
          toast.error("Unable to load activity types. Please try again later.");
          setActivityTypes([]);
        }
      } finally {
        if (!cancelled) setFetchingActivityTypes(false);
      }
    };

    fetchActivityTypes();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Reset form when activity type changes
  useEffect(() => {
    if (selectedActivityType) {
      setValues(initializeFormValues(selectedActivityType));
    setSelectedBrand(null);
    setSelectedCamp(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    }
  }, [selectedActivityType]);

  // Fetch brands
  useEffect(() => {
    let cancelled = false;

    const normalizeBrands = (rawList) => {
      if (!Array.isArray(rawList)) return [];

      return rawList
        .map((item) => {
          if (!item) return null;
          if (typeof item === "string") {
            return { id: item, name: item, defaultRxnDuration: "" };
          }

          if (typeof item === "object") {
            const id =
              item.id ?? item.brandCode ?? item.brandId ?? item.brandName;
            const label =
              item.brandName ?? item.name ?? item.displayName ?? id;
            const defaultRxnDuration =
              item.defaultRxnDuration ?? item.defaultFactor ?? "";
            const countType = item.countType ?? null;
            const unitFactor = item.unitFactor ?? null;
            const valueFactor = item.valueFactor ?? null;

            if (!id || !label) return null;
            return {
              id: String(id),
              name: String(label),
              defaultRxnDuration:
                defaultRxnDuration !== undefined && defaultRxnDuration !== null
                  ? String(defaultRxnDuration)
                  : "",
              countType: countType ? String(countType).toLowerCase() : null,
              unitFactor: unitFactor !== undefined && unitFactor !== null ? String(unitFactor) : null,
              valueFactor: valueFactor !== undefined && valueFactor !== null ? String(valueFactor) : null,
            };
          }

          return null;
        })
        .filter(Boolean);
    };

    const extractArray = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (!payload || typeof payload !== "object") return [];
      if (Array.isArray(payload.brands)) return payload.brands;
      if (Array.isArray(payload.data)) return payload.data;
      if (payload.data) return extractArray(payload.data);
      return [];
    };

    const fetchBrands = async () => {
      if (!token) return;
      try {
        setFetchingBrands(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/brands`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const normalized = normalizeBrands(extractArray(data));
          setBrandOptions(normalized);
        }
      } catch (error) {
        console.error("Failed to fetch brands:", error);
        if (!cancelled) {
          toast.error("Unable to load brand list. Please try again later.");
          setBrandOptions([]);
        }
      } finally {
        if (!cancelled) setFetchingBrands(false);
      }
    };

    fetchBrands();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Fetch camps
  useEffect(() => {
    let cancelled = false;

    const normalizeCamps = (rawList) => {
      if (!Array.isArray(rawList)) return [];

      return rawList
        .map((item) => {
          if (!item) return null;
          if (typeof item === "string") {
            return { id: item, name: item, defaultFactor: "" };
          }

          if (typeof item === "object") {
            const id = item.id ?? item.campId ?? item.campName;
            const label = item.campName ?? item.name ?? item.displayName ?? id;
            const defaultFactor = item.defaultFactor ?? item.campDefaultFactor ?? "";

            if (!id || !label) return null;
            return {
              id: String(id),
              name: String(label),
              defaultFactor:
                defaultFactor !== undefined && defaultFactor !== null
                  ? String(defaultFactor)
                  : "",
            };
          }

          return null;
        })
        .filter(Boolean);
    };

    const extractArray = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (!payload || typeof payload !== "object") return [];
      if (Array.isArray(payload.camps)) return payload.camps;
      if (Array.isArray(payload.data)) return payload.data;
      if (payload.data) return extractArray(payload.data);
      return [];
    };

    const fetchCamps = async () => {
      // Check if activitySpecificFields contains "campName" field
      const hasCampNameField = selectedActivityType?.activitySpecificFields?.some(
        (field) => field.fieldName === "campName"
      );
      if (!token || !selectedActivityType || !hasCampNameField) return;
      try {
        setFetchingCamps(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/camps`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const normalized = normalizeCamps(extractArray(data));
          setCampOptions(normalized);
        }
      } catch (error) {
        console.error("Failed to fetch camps:", error);
        if (!cancelled) {
          toast.error("Unable to load camp list. Please try again later.");
          setCampOptions([]);
        }
      } finally {
        if (!cancelled) setFetchingCamps(false);
      }
    };

    fetchCamps();

    return () => {
      cancelled = true;
    };
  }, [token, selectedActivityType]);

  const handleActivityTypeChange = (event) => {
    const activityTypeId = event.target.value;
    const activityType = activityTypes.find((at) => at.id === activityTypeId);
    setSelectedActivityType(activityType || null);
  };

  const handleChange = (event) => {
    const { name, value, files } = event.target;
    setValues((prev) => {
      if (name === "brandName") {
        const brand = brandOptions.find((option) => option.id === value);

        if (brand) {
          setSelectedBrand(brand);
          const updatedValues = {
            ...prev,
            brandName: brand.name,
            brandId: brand.id,
            defaultRxnDuration: brand.defaultRxnDuration,
          };
          
          // Reset fields based on brand's countType
          // If brand uses "unit", clear allValue; if "value", clear noOfUnits
            if (brand.countType === "unit") {
            updatedValues.allValue = "";
            } else if (brand.countType === "value") {
            updatedValues.noOfUnits = "";
            } else {
            // Fallback: clear both if countType is not set
              updatedValues.noOfUnits = "";
              updatedValues.allValue = "";
          }
          
          return updatedValues;
        }

        setSelectedBrand(null);
        return {
          ...prev,
          brandName: "",
          brandId: "",
          defaultRxnDuration: "",
          noOfUnits: "",
          allValue: "",
        };
      }

      if (name === "campName") {
        const camp = campOptions.find((option) => option.id === value);

        if (camp) {
          setSelectedCamp(camp);
          return {
            ...prev,
            campName: camp.name,
            campId: camp.id,
            defaultFactor: camp.defaultFactor || "",
          };
        }

        setSelectedCamp(null);
        return {
          ...prev,
          campName: "",
          campId: "",
          defaultFactor: "",
        };
      }

      // Validate image file type for uploadImage
      if (name === "uploadImage" && files && files[0]) {
        const file = files[0];
        const fileName = file.name.toLowerCase();
        const fileType = file.type.toLowerCase();
        
        const isJpeg = fileType === "image/jpeg" || fileType === "image/jpg" || 
                      fileName.endsWith(".jpg") || fileName.endsWith(".jpeg");
        
        if (!isJpeg) {
          toast.error("Please upload only JPG or JPEG format images.");
          if (fileInputRef.current) {
            fileInputRef.current.value = "";
          }
          return prev;
        }
      }

      return {
        ...prev,
        [name]: files ? files[0] ?? null : value,
      };
    });
  };

  // Get all fields (common + activity-specific) for the selected activity type
  const getAllFields = () => {
    if (!selectedActivityType) return COMMON_FIELDS;
    
    const activityFields = selectedActivityType.activitySpecificFields || [];
    return [...COMMON_FIELDS, ...activityFields];
  };

  // Render form field based on field definition
  const renderField = (field) => {
    const fieldValue = values[field.fieldName] || "";
    const isRequired = field.required;

    // Skip rxnDuration - it's automatically mapped to brand's defaultRxnDuration (shown as Default Factor)
    if (field.fieldName === "rxnDuration") {
      return null;
    }

    // Dynamic brand selection - check if field is brandName
    if (field.fieldName === "brandName") {
      return (
        <div key={field.fieldName}>
          <select
            name="brandName"
            value={values.brandId || ""}
            onChange={handleChange}
            className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
            required={isRequired}
          >
            <option value="" disabled>
              {fetchingBrands ? "Loading brands..." : "Select Brand*"}
            </option>
            {brandOptions.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
        </div>
      );
    }

    // Dynamic camp selection - check if field is campName
    if (field.fieldName === "campName") {
      return (
        <div key={field.fieldName}>
          <select
            name="campName"
            value={values.campId || ""}
            onChange={handleChange}
            className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
            required={isRequired}
          >
            <option value="" disabled>
              {fetchingCamps ? "Loading camps..." : "Select Camp*"}
            </option>
            {campOptions.map((camp) => (
              <option key={camp.id} value={camp.id}>
                {camp.name}
              </option>
            ))}
          </select>
        </div>
      );
    }

    if (field.fieldName === "speciality") {
      return (
        <div key={field.fieldName}>
          <select
            name="speciality"
            value={fieldValue}
            onChange={handleChange}
            className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
            required={isRequired}
          >
            <option value="">Select Speciality</option>
            {specialityOptions.map((option) => (
              <option key={option.key} value={option.value}>
                {option.value}
              </option>
            ))}
          </select>
        </div>
      );
    }

    // Handle dropdown type fields
    if (field.type === "dropdown" && field.options && Array.isArray(field.options)) {
      const fieldLabel = field.fieldName.charAt(0).toUpperCase() + field.fieldName.slice(1).replace(/([A-Z])/g, " $1");
      return (
        <div key={field.fieldName}>
          <select
            name={field.fieldName}
            value={fieldValue}
            onChange={handleChange}
            className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
            required={isRequired}
          >
            <option value="" disabled={isRequired}>
              {isRequired ? `Select ${fieldLabel}*` : `Select ${fieldLabel}`}
            </option>
            {field.options.map((option, index) => {
              // Handle both string and object options
              if (typeof option === "string") {
                return (
                  <option key={index} value={option}>
                    {option}
                  </option>
                );
              } else if (typeof option === "object" && option !== null) {
                const optionValue = option.value || option.label || String(option);
                const optionLabel = option.label || option.value || String(option);
                return (
                  <option key={index} value={optionValue}>
                    {optionLabel}
                  </option>
                );
              }
              return null;
            })}
          </select>
        </div>
      );
    }

    // Conditional rendering for noOfUnits based on brand's countType
    if (field.fieldName === "noOfUnits") {
      // Hide if brand is selected and countType is "value"
      if (selectedBrand && selectedBrand.countType === "value") {
        return null;
      }
      // Show with appropriate required state
      const isRequiredForBrand = selectedBrand?.countType === "unit" || isRequired;
      return (
        <div key={field.fieldName}>
          <input
            type="number"
            name={field.fieldName}
            value={fieldValue}
            onChange={handleChange}
            className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
            placeholder={selectedBrand?.countType === "unit" ? "No. of Units*" : "No. of Units"}
            min="1"
            required={isRequiredForBrand}
          />
        </div>
      );
    }

    // Conditional rendering for allValue based on brand's countType
    if (field.fieldName === "allValue") {
      // Hide if brand is selected and countType is "unit"
      if (selectedBrand && selectedBrand.countType === "unit") {
        return null;
      }
      // Show with appropriate required state
      const isRequiredForBrand = selectedBrand?.countType === "value" || isRequired;
      return (
        <div key={field.fieldName}>
          <input
            type="number"
            name={field.fieldName}
            value={fieldValue}
            onChange={handleChange}
            className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
            placeholder={selectedBrand?.countType === "value" ? "All Value*" : "All Value"}
            min="1"
            required={isRequiredForBrand}
          />
        </div>
      );
    }

    // Default input field
    const inputType = field.type === "number" ? "number" : field.fieldName === "mobNo" ? "tel" : "text";
    const placeholder = field.fieldName.charAt(0).toUpperCase() + field.fieldName.slice(1).replace(/([A-Z])/g, " $1") + (isRequired ? "*" : "");

    return (
      <div key={field.fieldName} className={field.fieldName === "drName" ? "sm:col-span-2" : ""}>
        <input
          type={inputType}
          name={field.fieldName}
          value={fieldValue}
          onChange={handleChange}
          className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
          placeholder={placeholder}
          min={field.type === "number" ? "1" : undefined}
          required={isRequired}
        />
      </div>
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!user?.id) {
      toast.error("Unable to determine your user ID.");
      return;
    }

    if (!selectedActivityType) {
      toast.error("Please select an activity type.");
      return;
    }

    if (!values.uploadImage) {
      toast.error("Please upload proof.");
      return;
    }

    // Validate image file type
    if (values.uploadImage) {
      const fileName = values.uploadImage.name.toLowerCase();
      const fileType = values.uploadImage.type.toLowerCase();
      
      const isJpeg = fileType === "image/jpeg" || fileType === "image/jpg" || 
                    fileName.endsWith(".jpg") || fileName.endsWith(".jpeg");
      
      if (!isJpeg) {
        toast.error("Please upload only JPG or JPEG format images.");
        return;
      }
    }

    // Validate required fields
    const allFields = getAllFields();
    const missingFields = [];
    
    allFields.forEach((field) => {
      if (field.required && !values[field.fieldName]) {
        missingFields.push(field.fieldName);
      }
    });

    // Validate brand-specific fields based on countType
    // Only validate if the activity type actually has these fields defined
    if (selectedBrand && allFields.find(f => f.fieldName === "brandName")) {
      const hasNoOfUnitsField = allFields.find(f => f.fieldName === "noOfUnits");
      const hasAllValueField = allFields.find(f => f.fieldName === "allValue");
      
      if (selectedBrand.countType === "unit") {
        // Only require noOfUnits if the field exists in activity-specific fields
        if (hasNoOfUnitsField && !values.noOfUnits) {
          missingFields.push("noOfUnits");
        }
      } else if (selectedBrand.countType === "value") {
        // Only require allValue if the field exists in activity-specific fields
        if (hasAllValueField && !values.allValue) {
          missingFields.push("allValue");
        }
      } else if (!selectedBrand.countType) {
        // Fallback: at least one should be filled if countType is not set
        // But only if at least one of these fields exists in the activity type
        if ((hasNoOfUnitsField || hasAllValueField) && !values.noOfUnits && !values.allValue) {
          missingFields.push("noOfUnits or allValue");
        }
      }
    }

    if (missingFields.length > 0) {
      toast.error(`Please fill all required fields: ${missingFields.join(", ")}`);
        return;
    }

    const formData = new FormData();
    formData.append("uploadImage", values.uploadImage);
    formData.append("type", selectedActivityType.typeName);

    // Common fields
    formData.append("drName", values.drName || "");
    formData.append("speciality", values.speciality || "");
    formData.append("mobNo", values.mobNo || "");
    formData.append("scCode", values.scCode || "");

    // Track fields already added to prevent duplicates
    const addedFields = new Set();

    // Activity-specific fields
    if (selectedActivityType.activitySpecificFields) {
      selectedActivityType.activitySpecificFields.forEach((field) => {
        // Skip rxnDuration - it uses the brand's defaultRxnDuration (shown as Default Factor)
        if (field.fieldName === "rxnDuration") {
          return;
        }
        const value = values[field.fieldName];
        if (value !== undefined && value !== null && value !== "") {
          // Trim string values
          const finalValue = typeof value === "string" ? value.trim() : value;
          formData.append(field.fieldName, finalValue);
          addedFields.add(field.fieldName);
        }
      });
    }

    try {
      setSubmitting(true);

      const endpoint = `${BASE_URL}/api/mr/upload/${user.id}`;
      const typeLabel = selectedActivityType.typeName.charAt(0).toUpperCase() + selectedActivityType.typeName.slice(1);
      const successMessage = `${typeLabel} uploaded successfully.`;

      await axios.post(endpoint, formData, {
        headers: {
          Authorization: token ? `Bearer ${token}` : undefined,
        },
      });

      toast.success(successMessage);

      // Reset form
      setValues(initializeFormValues(selectedActivityType));
      setSelectedBrand(null);
      setSelectedCamp(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      console.error("Upload failed:", error);
      const typeLabel = selectedActivityType.typeName;
      const message =
        error?.response?.data?.message ?? `Failed to upload ${typeLabel}.`;
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const role = user?.role?.toLowerCase?.() ?? "";

  if (role === "flm") {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-4 pb-20 text-slate-900">
        <div className="max-w-4xl mx-auto">
          <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-5 shadow-sm backdrop-blur">
            <h1 className="text-xl font-semibold text-slate-800">
              Upload Prescription
            </h1>
            <p className="mt-3 text-sm text-slate-500">
              Uploading prescriptions is not available for FLM users. Visit the{" "}
              <Link to="/actions" className="text-primary underline">
                Actions
              </Link>{" "}
              page to review pending approvals.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const getUploadTypeLabel = () => {
    if (!selectedActivityType) return "Upload";
    return selectedActivityType.typeName.charAt(0).toUpperCase() + selectedActivityType.typeName.slice(1);
  };

  const allFields = getAllFields();

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-2 pb-16 text-slate-900 font-sans">
      <div className="max-w-4xl mx-auto space-y-2">
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200 px-2 py-2 shadow-sm backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-semibold tracking-wide text-slate-700 sm:text-lg capitalize">
              Upload {getUploadTypeLabel()}
            </h1>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold tracking-wide text-slate-500 capitalize whitespace-nowrap">
                Type:
              </label>
              <select
                value={selectedActivityType?.id || ""}
                onChange={handleActivityTypeChange}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] text-slate-700 shadow-sm focus:border-primary focus:outline-none"
                disabled={fetchingActivityTypes}
              >
                <option value="" disabled>
                  {fetchingActivityTypes ? "Loading..." : "Select Type"}
                </option>
                {activityTypes.map((at) => (
                  <option key={at.id} value={at.id}>
                    {at.typeName.charAt(0).toUpperCase() + at.typeName.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {selectedActivityType && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:p-2.5"
        >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3">
            <label
              htmlFor="uploadImage"
              className="text-[11px] font-semibold tracking-wide text-slate-500 capitalize mb-1 block"
            >
              Upload Proof <span className="text-rose-500">*</span>
            </label>
            <div className="mt-0.5 relative">
              <label
                htmlFor="uploadImage"
                className="flex flex-col items-center justify-center w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 px-4 py-6 cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors"
              >
                <div className="flex flex-col items-center justify-center">
                  <svg
                    className="w-10 h-10 mb-2 text-slate-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                    />
                  </svg>
                  <p className="mb-1 text-sm font-semibold text-slate-700">
                    {values.uploadImage
                      ? values.uploadImage.name
                      : "Click to upload"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {values.uploadImage
                      ? "Click to change file"
                      : "JPG, JPEG up to 5MB"}
                  </p>
                </div>
                <input
                  id="uploadImage"
                  name="uploadImage"
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg"
                  onChange={handleChange}
                  className="hidden"
                />
              </label>
              {values.uploadImage && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setValues((prev) => ({ ...prev, uploadImage: null }));
                    if (fileInputRef.current) {
                      fileInputRef.current.value = "";
                    }
                  }}
                  className="absolute top-2 right-2 rounded-full bg-rose-500 text-white p-1 hover:bg-rose-600 transition-colors shadow-sm"
                  aria-label="Clear file"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              )}
            </div>
          </div>

              {/* Render all fields dynamically */}
              {allFields.map((field) => renderField(field))}

              {/* Dynamic Default Factor Display - show if brandName field exists and brand is selected */}
              {allFields.find(f => f.fieldName === "brandName") && selectedBrand && values.defaultRxnDuration && (
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50 px-2 py-1.5 text-sm text-slate-600">
                <span className="text-[11px] font-semibold text-slate-500 capitalize">
                  Default Factor
                </span>
                <span className="text-base font-semibold text-slate-900">
                  {values.defaultRxnDuration || "—"}
                </span>
              </div>
            </div>
          )}

              {/* Dynamic Default Factor Display - show if campName field exists and camp is selected */}
              {allFields.find(f => f.fieldName === "campName") && selectedCamp && values.defaultFactor && (
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50 px-2 py-1.5 text-sm text-slate-600">
                <span className="text-[11px] font-semibold text-slate-500 capitalize">
                  Default Factor
                </span>
                <span className="text-base font-semibold text-slate-900">
                  {values.defaultFactor || "—"}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="mt-2 flex justify-center">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200 px-4 py-1.5 text-sm font-semibold text-primary shadow-sm transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>
      </form>
        )}

        {!selectedActivityType && !fetchingActivityTypes && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <p className="text-slate-500">No activity types available. Please contact administrator.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Upload;
