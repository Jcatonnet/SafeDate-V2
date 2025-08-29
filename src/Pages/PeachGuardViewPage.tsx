import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  Alert,
} from "react-native";
import { ref, onValue, off } from "firebase/database";
import { db } from "../../fireBaseConfig";
import { FormDataState, LocationData } from "../utils/types";
import { dateFormat } from "../utils/dateTransformer";

interface PeachGuardViewPageProps {
  route: {
    params: {
      userId?: string;
      dateId?: string;
      phoneNumber?: string;
    };
  };
  navigation?: any;
}

export const PeachGuardViewPage: React.FC<PeachGuardViewPageProps> = ({
  route,
  navigation,
}) => {
  const { userId, dateId, phoneNumber } = route.params;
  const [ongoingDate, setOngoingDate] = useState<FormDataState | null>(null);
  const [lastLocationUpdate, setLastLocationUpdate] = useState<string>("");

  useEffect(() => {
    // If phoneNumber is provided, access data from PeachGuard path
    if (phoneNumber && dateId) {
      const normalizedPhone = phoneNumber.replace(/\D/g, "");
      const dateRef = ref(db, `peachguards/${normalizedPhone}/${dateId}`);

      const listener = onValue(dateRef, (snapshot) => {
        if (snapshot.exists()) {
          const dateData = snapshot.val() as FormDataState;
          setOngoingDate(dateData);
          if (dateData.location) {
            setLastLocationUpdate(
              new Date(dateData.location.timestamp).toLocaleTimeString()
            );
          }
        }
      });

      return () => off(dateRef, "value", listener);
    }

    // Fallback to original behavior for direct user access
    if (!userId) return;

    let dateRef;

    if (dateId) {
      // If we have a specific dateId, listen to that specific date
      dateRef = ref(db, `users/${userId}/dates/${dateId}`);
    } else {
      // Fallback to finding ongoing date (original behavior)
      dateRef = ref(db, `users/${userId}/dates`);
    }

    const listener = onValue(dateRef, (snapshot) => {
      if (snapshot.exists()) {
        if (dateId) {
          // Single date
          const dateData = snapshot.val() as FormDataState;
          setOngoingDate(dateData);
          if (dateData.location) {
            setLastLocationUpdate(
              new Date(dateData.location.timestamp).toLocaleTimeString()
            );
          }
        } else {
          // Find ongoing date
          const dates = snapshot.val();
          const ongoingDateData = Object.values(dates).find(
            (date: any) => date.status === "ongoing"
          ) as FormDataState;

          if (ongoingDateData) {
            setOngoingDate(ongoingDateData);
            if (ongoingDateData.location) {
              setLastLocationUpdate(
                new Date(
                  ongoingDateData.location.timestamp
                ).toLocaleTimeString()
              );
            }
          } else {
            setOngoingDate(null);
          }
        }
      } else {
        setOngoingDate(null);
      }
    });

    return () => {
      off(dateRef, "value", listener);
    };
  }, [userId, dateId]);

  const openLocationInMaps = () => {
    if (!ongoingDate?.location) {
      Alert.alert(
        "Location unavailable",
        "No location is currently being shared."
      );
      return;
    }

    const { latitude, longitude } = ongoingDate.location;
    const url = `https://maps.apple.com/?q=${latitude},${longitude}`;
    Linking.openURL(url);
  };

  const getLocationStatus = () => {
    if (!ongoingDate?.isLocationSharingEnabled) {
      return "📍 Location disabled";
    }
    if (!ongoingDate.location) {
      return "📍 Waiting for location...";
    }
    return `📍 Last location: ${lastLocationUpdate}`;
  };

  if (!ongoingDate) {
    return (
      <View style={styles.container}>
        <Text style={styles.noDateText}>🍑 No ongoing date</Text>
        <Text style={styles.subtitle}>
          You will be notified when a new date begins.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ alignItems: "center" }}
    >
      <Text style={styles.title}>🛡️ PeachGuard Mode</Text>
      <Text style={styles.subtitle}>
        You are monitoring the date of{" "}
        <Text style={styles.highlight}>{ongoingDate.peachGuard.name}</Text>
      </Text>

      <View style={styles.dateInfoContainer}>
        <View style={styles.infoRow}>
          <Text style={styles.label}>Title:</Text>
          <Text style={styles.value}>{ongoingDate.dateTitle}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.label}>With:</Text>
          <Text style={styles.value}>{ongoingDate.dateMateName}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.label}>Activity:</Text>
          <Text style={styles.value}>{ongoingDate.activityName}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.label}>Start:</Text>
          <Text style={styles.value}>
            {dateFormat(ongoingDate.dateTimeStart)}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.label}>Expected end:</Text>
          <Text style={styles.value}>
            {dateFormat(ongoingDate.dateTimeEnd)}
          </Text>
        </View>

        <View style={styles.probabilityContainer}>
          <Text style={styles.probabilityLabel}>Hotness probability:</Text>
          <View style={styles.probabilityBar}>
            <View
              style={[
                styles.probabilityFill,
                {
                  width: `${ongoingDate.probability}%`,
                  backgroundColor:
                    ongoingDate.probability > 70
                      ? "#4CAF50"
                      : ongoingDate.probability > 40
                      ? "#FF9800"
                      : "#F44336",
                },
              ]}
            />
          </View>
          <Text style={styles.probabilityText}>{ongoingDate.probability}%</Text>
        </View>
      </View>

      <View style={styles.locationContainer}>
        <Text style={styles.locationStatus}>{getLocationStatus()}</Text>
        {ongoingDate.location && (
          <>
            <View style={styles.coordinatesContainer}>
              <Text style={styles.coordinatesText}>
                📍 Lat: {ongoingDate.location.latitude.toFixed(6)}
              </Text>
              <Text style={styles.coordinatesText}>
                📍 Lng: {ongoingDate.location.longitude.toFixed(6)}
              </Text>
              {ongoingDate.location.accuracy && (
                <Text style={styles.accuracyText}>
                  🎯 Accuracy: ±{Math.round(ongoingDate.location.accuracy)}m
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={styles.mapButton}
              onPress={openLocationInMaps}
            >
              <Text style={styles.mapButtonText}>🗺️ View on map</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={styles.callButton}
          onPress={() => {
            if (ongoingDate.peachGuard.phone) {
              Linking.openURL(`tel:${ongoingDate.peachGuard.phone}`);
            }
          }}
        >
          <Text style={styles.callButtonText}>📞 Call</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.emergencyButton}>
          <Text style={styles.emergencyButtonText}>🚨 Emergency</Text>
        </TouchableOpacity>
      </View>

      {navigation && (
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: "white",
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#29B7AE",
    marginBottom: 10,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 30,
  },
  highlight: {
    fontWeight: "bold",
    color: "#29B7AE",
  },
  noDateText: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#29B7AE",
    textAlign: "center",
    marginTop: 100,
  },
  dateInfoContainer: {
    width: "100%",
    backgroundColor: "#f8f9fa",
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    alignItems: "center",
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    flex: 1,
  },
  value: {
    fontSize: 16,
    color: "#666",
    flex: 2,
    textAlign: "right",
  },
  probabilityContainer: {
    marginTop: 15,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: "#e0e0e0",
  },
  probabilityLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 10,
  },
  probabilityBar: {
    height: 20,
    backgroundColor: "#e0e0e0",
    borderRadius: 10,
    overflow: "hidden",
    marginBottom: 5,
  },
  probabilityFill: {
    height: "100%",
    borderRadius: 10,
  },
  probabilityText: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
  },
  locationContainer: {
    width: "100%",
    backgroundColor: "#f0f8ff",
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
    alignItems: "center",
  },
  locationStatus: {
    fontSize: 16,
    color: "#333",
    marginBottom: 15,
    textAlign: "center",
  },
  mapButton: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
  },
  mapButtonText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 16,
  },
  actionsContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
    width: "100%",
    marginTop: 20,
  },
  callButton: {
    backgroundColor: "#4CAF50",
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
    flex: 1,
    marginRight: 10,
    alignItems: "center",
  },
  callButtonText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 18,
  },
  emergencyButton: {
    backgroundColor: "#F44336",
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
    flex: 1,
    marginLeft: 10,
    alignItems: "center",
  },
  emergencyButtonText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 18,
  },
  coordinatesContainer: {
    marginBottom: 15,
    alignItems: "center",
  },
  coordinatesText: {
    fontSize: 14,
    color: "#333",
    fontFamily: "monospace",
    marginBottom: 2,
  },
  accuracyText: {
    fontSize: 12,
    color: "#666",
    marginTop: 5,
  },
  backButton: {
    alignSelf: "center",
    marginVertical: 20,
  },
  backButtonText: {
    fontSize: 16,
    color: "#29B7AE",
    fontWeight: "500",
  },
});
