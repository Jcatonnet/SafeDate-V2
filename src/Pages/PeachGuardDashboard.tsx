import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Linking,
} from "react-native";
import { ref, onValue, off } from "firebase/database";
import { db } from "../../fireBaseConfig";
import { FormDataState } from "../utils/types";
import { dateFormat } from "../utils/dateTransformer";

interface PeachGuardDashboardProps {
  route: {
    params: {
      phoneNumber: string;
    };
  };
  navigation: any;
}

interface DateWithId extends FormDataState {
  id: string;
  userId: string;
}

export const PeachGuardDashboard: React.FC<PeachGuardDashboardProps> = ({
  route,
  navigation,
}) => {
  const { phoneNumber } = route.params;
  const [dates, setDates] = useState<DateWithId[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadPeachGuardDates();
    return () => {
      // Clean up listeners when component unmounts
      const peachGuardRef = ref(db, `peachguards/${phoneNumber}`);
      off(peachGuardRef);
    };
  }, [phoneNumber]);

  const loadPeachGuardDates = () => {
    setIsLoading(true);
    const peachGuardRef = ref(db, `peachguards/${phoneNumber}`);

    const listener = onValue(peachGuardRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const datesList: DateWithId[] = [];

        Object.keys(data).forEach((dateId) => {
          const dateData = data[dateId];
          datesList.push({
            ...dateData,
            id: dateId,
          });
        });

        // Sort by date (most recent first)
        datesList.sort(
          (a, b) =>
            new Date(b.dateTimeStart).getTime() -
            new Date(a.dateTimeStart).getTime()
        );
        setDates(datesList);
      } else {
        setDates([]);
      }
      setIsLoading(false);
      setRefreshing(false);
    });

    return () => {
      off(peachGuardRef, "value", listener);
    };
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadPeachGuardDates();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "ongoing":
        return "#4CAF50";
      case "finished":
        return "#666";
      default:
        return "#FF9800";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "ongoing":
        return "🟢 Ongoing";
      case "finished":
        return "⚪ Completed";
      default:
        return "🟡 Scheduled";
    }
  };

  const handleCallPeach = (phoneNumber: string) => {
    if (phoneNumber) {
      Linking.openURL(`tel:${phoneNumber}`);
    } else {
      Alert.alert("Error", "Phone number not available");
    }
  };

  const viewDateDetails = (date: DateWithId) => {
    navigation.navigate("PeachGuardViewPage", {
      userId: date.userId,
      dateId: date.id,
      phoneNumber: phoneNumber,
    });
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading your dates...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <View style={styles.header}>
        <Text style={styles.title}>🛡️ My Monitoring</Text>
        <Text style={styles.subtitle}>
          Phone:{" "}
          {phoneNumber.replace(
            /(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/,
            "+33 $1 $2 $3 $4 $5"
          )}
        </Text>
      </View>

      {dates.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>🍑 No dates found</Text>
          <Text style={styles.emptySubtext}>
            You will be notified when someone assigns you as their PeachGuard
          </Text>
        </View>
      ) : (
        dates.map((date) => (
          <View key={date.id} style={styles.dateCard}>
            <View style={styles.dateHeader}>
              <Text style={styles.dateTitle}>{date.dateTitle}</Text>
              <Text
                style={[styles.status, { color: getStatusColor(date.status) }]}
              >
                {getStatusText(date.status)}
              </Text>
            </View>

            <View style={styles.dateInfo}>
              <Text style={styles.infoRow}>
                <Text style={styles.label}>With: </Text>
                <Text style={styles.value}>{date.dateMateName}</Text>
              </Text>

              <Text style={styles.infoRow}>
                <Text style={styles.label}>Activity: </Text>
                <Text style={styles.value}>{date.activityName}</Text>
              </Text>

              <Text style={styles.infoRow}>
                <Text style={styles.label}>Start: </Text>
                <Text style={styles.value}>
                  {dateFormat(date.dateTimeStart)}
                </Text>
              </Text>

              <Text style={styles.infoRow}>
                <Text style={styles.label}>Expected end: </Text>
                <Text style={styles.value}>{dateFormat(date.dateTimeEnd)}</Text>
              </Text>

              {date.probability !== undefined && (
                <Text style={styles.infoRow}>
                  <Text style={styles.label}>Lucky score: </Text>
                  <Text style={styles.value}>{date.probability}%</Text>
                </Text>
              )}
            </View>

            <View style={styles.actionsContainer}>
              <TouchableOpacity
                style={styles.detailsButton}
                onPress={() => viewDateDetails(date)}
              >
                <Text style={styles.detailsButtonText}>
                  📍 View details & location
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.callButton}
                onPress={() => handleCallPeach(date.peachGuard?.phone)}
              >
                <Text style={styles.callButtonText}>📞</Text>
              </TouchableOpacity>
            </View>

            {date.location && date.isLocationSharingEnabled && (
              <View style={styles.locationInfo}>
                <Text style={styles.locationText}>
                  📍 Location shared - Last update:{" "}
                  {new Date(date.location.timestamp).toLocaleTimeString()}
                </Text>
              </View>
            )}
          </View>
        ))
      )}

      <TouchableOpacity
        style={styles.backButton}
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.backButtonText}>← Back to login</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "white",
    padding: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "white",
  },
  loadingText: {
    fontSize: 16,
    color: "#666",
  },
  header: {
    marginBottom: 30,
    alignItems: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#29B7AE",
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14,
    color: "#666",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 100,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#29B7AE",
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
  },
  dateCard: {
    backgroundColor: "#f8f9fa",
    borderRadius: 15,
    padding: 20,
    marginBottom: 15,
    borderLeftWidth: 4,
    borderLeftColor: "#29B7AE",
  },
  dateHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  dateTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    flex: 1,
  },
  status: {
    fontSize: 14,
    fontWeight: "600",
  },
  dateInfo: {
    marginBottom: 15,
  },
  infoRow: {
    marginBottom: 8,
    fontSize: 16,
  },
  label: {
    fontWeight: "600",
    color: "#333",
  },
  value: {
    color: "#666",
  },
  actionsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detailsButton: {
    backgroundColor: "#29B7AE",
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 10,
    flex: 1,
    marginRight: 10,
  },
  detailsButtonText: {
    color: "white",
    fontWeight: "bold",
    textAlign: "center",
  },
  callButton: {
    backgroundColor: "#4CAF50",
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 10,
    minWidth: 50,
    alignItems: "center",
  },
  callButtonText: {
    fontSize: 20,
  },
  locationInfo: {
    backgroundColor: "#e3f2fd",
    padding: 10,
    borderRadius: 8,
    marginTop: 10,
  },
  locationText: {
    fontSize: 12,
    color: "#1976d2",
    textAlign: "center",
  },
  backButton: {
    alignSelf: "center",
    marginTop: 20,
    marginBottom: 20,
  },
  backButtonText: {
    fontSize: 16,
    color: "#29B7AE",
    fontWeight: "500",
  },
});
