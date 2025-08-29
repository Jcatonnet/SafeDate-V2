import { View, StyleSheet, Text, Image, TouchableOpacity, Linking, ScrollView, Switch, Alert } from "react-native"
import { useDispatch, useSelector } from "react-redux";
import { selectFormData, setEndTime, setProbability, setLocationSharingEnabled } from "../utils/formDataSlice";
import { dateFormat } from "../utils/dateTransformer";
import { SliderScreen } from "../Components/Slider/Slider";
import { useCallback, useEffect, useState } from "react";
import { AppDispatch } from "../utils/store";
import { ref, query, orderByChild, equalTo, onValue, off, set, update } from 'firebase/database';
import { auth, db } from "../../fireBaseConfig";
import { FormDataState } from "../utils/types";
import { locationService } from "../utils/locationService";
import _ from 'lodash';


export const MyDatePage = () => {
  const formData = useSelector(selectFormData);
  const [dateData, setDateData] = useState<FormDataState | null > (null);
  const currentUser = auth.currentUser;
  const userId = currentUser ? currentUser.uid : null;
  const [selectedProbility, setSelectedProbability] = useState<number>(dateData ? dateData.probability : 0)
  const [dateTimeEnd, setDateTimeEnd] = useState<string>(dateData? dateData.dateTimeEnd: '');
  const [isLocationEnabled, setIsLocationEnabled] = useState<boolean>(dateData?.isLocationSharingEnabled || false);

  const dispatch: AppDispatch = useDispatch();

  const updateProbabilityInFirebase = useCallback(
    _.debounce(async (probability: number) => {
      if (userId && dateData) {
        const dateRef = ref(db, `users/${userId}/dates/${dateData.id}`);
        await set(dateRef, {
            ...dateData, 
            probability: probability
        });
      }
    }, 1000),
    [userId, dateData]
  );
    
    const handleChange = useCallback((lowValue: number) => {
      setSelectedProbability(lowValue);
      dispatch(setProbability(lowValue));
    }, [dispatch]);
    
    const handleAddTime = async () => {
      try {
          const date = new Date(dateTimeEnd);
          date.setHours(date.getHours() + 1)
          const newDateTimeEnd = date.toISOString();
          setDateTimeEnd(newDateTimeEnd)
          dispatch(setEndTime(newDateTimeEnd))
          
          if (userId && dateData) {
              const dateRef = ref(db, `users/${userId}/dates/${dateData.id}`);
              await update(dateRef, {
                  dateTimeEnd: newDateTimeEnd
              });
          }
      } catch (error) {
          console.error("Failed to update dateTimeEnd:", error);
      }
  }

  const handleLocationToggle = async (value: boolean) => {
    setIsLocationEnabled(value);
    dispatch(setLocationSharingEnabled(value));

    if (userId && dateData) {
      const dateRef = ref(db, `users/${userId}/dates/${dateData.id}`);
      await update(dateRef, {
        isLocationSharingEnabled: value
      });

      // Also update PeachGuard data if exists
      if (dateData.peachGuard && dateData.peachGuard.phone) {
        const normalizedPhone = dateData.peachGuard.phone.replace(/\D/g, '');
        const peachGuardRef = ref(db, `peachguards/${normalizedPhone}/${dateData.id}`);
        await update(peachGuardRef, {
          isLocationSharingEnabled: value
        });
      }

      if (value) {
        const success = await locationService.startLocationTracking(userId, dateData.id);
        if (!success) {
          Alert.alert(
            "Location unavailable",
            "Unable to enable geolocation. Check your permissions."
          );
          setIsLocationEnabled(false);
          dispatch(setLocationSharingEnabled(false));
          await update(dateRef, { isLocationSharingEnabled: false });
          // Also update PeachGuard data
          if (dateData.peachGuard && dateData.peachGuard.phone) {
            const normalizedPhone = dateData.peachGuard.phone.replace(/\D/g, '');
            const peachGuardRef = ref(db, `peachguards/${normalizedPhone}/${dateData.id}`);
            await update(peachGuardRef, { isLocationSharingEnabled: false });
          }
        }
      } else {
        await locationService.stopLocationTracking();
      }
    }
  };

  const handleEndDate = async () => {
    if (!userId || !dateData) return;

    Alert.alert(
      "End Date",
      "Are you sure you want to end this date and mark yourself as home safe?",
      [
        {
          text: "Cancel",
          style: "cancel"
        },
        {
          text: "End Date",
          onPress: async () => {
            try {
              // Update status to "finished" in user's data
              const dateRef = ref(db, `users/${userId}/dates/${dateData.id}`);
              await update(dateRef, {
                status: "finished",
                endedAt: Date.now()
              });

              // Also update PeachGuard data if exists
              if (dateData.peachGuard && dateData.peachGuard.phone) {
                const normalizedPhone = dateData.peachGuard.phone.replace(/\D/g, '');
                const peachGuardRef = ref(db, `peachguards/${normalizedPhone}/${dateData.id}`);
                await update(peachGuardRef, {
                  status: "finished",
                  endedAt: Date.now()
                });
              }

              // Stop location tracking if active
              if (isLocationEnabled) {
                await locationService.stopLocationTracking();
              }

              Alert.alert(
                "Date Ended",
                "Your date has been successfully ended. Your PeachGuard has been notified that you're home safe!",
                [
                  {
                    text: "OK",
                    onPress: () => {
                      // Navigate back to home or wherever appropriate
                      // For now, just log success
                      console.log("Date ended successfully");
                    }
                  }
                ]
              );
            } catch (error) {
              console.error("Error ending date:", error);
              Alert.alert("Error", "Failed to end date. Please try again.");
            }
          }
        }
      ]
    );
  };

    useEffect(() => {
      updateProbabilityInFirebase(selectedProbility);
      return () => {
        updateProbabilityInFirebase.cancel();
      };
    }, [selectedProbility, updateProbabilityInFirebase]);

    useEffect(() => {
      const dateRef = ref(db, `users/${userId}/dates`);
      
      const listener = onValue(dateRef, (snapshot) => {
        if (snapshot.exists()) {
          const allDates = snapshot.val();
          
          // First look for ongoing date
          const ongoingDate = Object.values(allDates).find((date: any) => date.status === "ongoing");
          
          if (ongoingDate) {
            setDateData(ongoingDate as FormDataState);
            setSelectedProbability(ongoingDate.probability);
            setDateTimeEnd(ongoingDate.dateTimeEnd);
            setIsLocationEnabled(ongoingDate.isLocationSharingEnabled || false);
          } else {
            // If no ongoing date, find the most recent finished date
            const finishedDates = Object.values(allDates).filter((date: any) => date.status === "finished");
            if (finishedDates.length > 0) {
              // Sort by endedAt timestamp (most recent first)
              const sortedFinished = finishedDates.sort((a: any, b: any) => (b.endedAt || 0) - (a.endedAt || 0));
              const mostRecentFinished = sortedFinished[0] as FormDataState;
              
              setDateData(mostRecentFinished);
              setSelectedProbability(mostRecentFinished.probability);
              setDateTimeEnd(mostRecentFinished.dateTimeEnd);
              setIsLocationEnabled(false); // Location is always disabled for finished dates
            } else {
              setDateData(null);
            }
          }
        } else {
          setDateData(null);
        }
      });
    
      return () => {
        off(dateRef, 'value', listener);
      };
    }, []);
    

    const isDateFinished = dateData?.status === "finished";

    if (!dateData) {
      return (
        <ScrollView style={styles.pageContainer} contentContainerStyle={{ alignItems: 'center' }}>
          <Text style={styles.subtitle}>No date found</Text>
          <Text style={styles.info}>You don't have any ongoing or recent dates.</Text>
        </ScrollView>
      );
    }

    return (
      <ScrollView style={styles.pageContainer} contentContainerStyle={{ alignItems: 'center' }}>
        {isDateFinished ? (
          <>
            <Text style={styles.subtitleFinished}>✅ Date Completed!</Text>
            <Text style={styles.infoFinished}>
              Your date ended successfully and your PeachGuard was notified that you're home safe.
            </Text>
            
            <View style={styles.finishedContainer}>
              <Text style={styles.finishedTitle}>📋 Date Summary</Text>
              <Text style={styles.finishedDetail}>With: {dateData.dateMateName}</Text>
              <Text style={styles.finishedDetail}>Activity: {dateData.activityName}</Text>
              <Text style={styles.finishedDetail}>Started: {dateFormat(dateData.dateTimeStart)}</Text>
              <Text style={styles.finishedDetail}>Ended: {dateData.endedAt ? new Date(dateData.endedAt).toLocaleString() : "Recently"}</Text>
              <Text style={styles.finishedDetail}>Final Hotness: {dateData.probability}% 🔥</Text>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.subtitle}>🍑 We hope this is going well !🔥</Text>
            <Text style={styles.info}>You can update some info of your current date. We will send a notification to your peach guard with new information</Text>

            <View style={styles.containerSumUp}>
              <SliderScreen value={selectedProbility} onValueChange={handleChange}/>
              <View style={styles.sumup}>
                <Text style={styles.text}>Date end at: {dateFormat(dateData.dateTimeEnd)}</Text>
                <TouchableOpacity style={styles.button} onPress={handleAddTime}>
                  <Text style={styles.buttonText}>Add +1h</Text>
                </TouchableOpacity>
              </View>
              
              <View style={styles.locationContainer}>
                <Text style={styles.text}>📍 Share location with PeachGuard</Text>
                <Switch
                  trackColor={{ false: '#767577', true: '#29B7AE' }}
                  thumbColor={isLocationEnabled ? '#f5dd4b' : '#f4f3f4'}
                  ios_backgroundColor="#3e3e3e"
                  onValueChange={handleLocationToggle}
                  value={isLocationEnabled}
                />
              </View>
            </View>

            <TouchableOpacity style={styles.buttonEnd} onPress={handleEndDate}>
              <Text style={styles.buttonText}>End the date. Home safe</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.buttonAlert} onPress={() => console.log('send', formData)}>
              <Text style={styles.buttonText}>Call me</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    )
}

const styles = StyleSheet.create({
    pageContainer: {
        marginTop: 30
        
    },
  subtitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'left',
    color: '#29B7AE'
  },
  info: {
    paddingHorizontal: 15,
    marginTop: 20,
    fontSize: 16,    
    color: '#29B7AE'
  },
  containerSumUp: {
    padding: 15,
    display: "flex",
    alignItems: 'center',
    width: "100%",
  },
  sumup: {
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    width: "100%",
    marginBottom: 20,
  },
  text: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#29B7AE',
    flexShrink: 1
  },
  icon: {
    width: 30,
    height: 30,
    marginHorizontal: 10,
    alignSelf: 'flex-start'
  }, 
  button: {
    backgroundColor: '#29B7AE',
    padding: 15,
    borderRadius: 5,
    alignItems: 'center',
    width: "30%",
  },
  buttonAlert: {
    backgroundColor: '#EC0808',
    padding: 15,
    borderRadius: 5,
    alignItems: 'center',
    width: "50%",
    marginBottom: 20
  },
  buttonEnd: {
    backgroundColor: '#29B7AE',
    padding: 15,
    borderRadius: 5,
    alignItems: 'center',
    width: "50%",
    marginBottom: 20
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    marginTop: 15,
    width: '100%',
  },
  subtitleFinished: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
    color: '#4CAF50'
  },
  infoFinished: {
    paddingHorizontal: 15,
    marginTop: 20,
    marginBottom: 30,
    fontSize: 16,
    color: '#4CAF50',
    textAlign: 'center',
    lineHeight: 22,
  },
  finishedContainer: {
    backgroundColor: '#f0f8ff',
    borderRadius: 15,
    padding: 20,
    marginHorizontal: 15,
    width: '90%',
  },
  finishedTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#29B7AE',
    marginBottom: 15,
    textAlign: 'center',
  },
  finishedDetail: {
    fontSize: 16,
    color: '#333',
    marginBottom: 8,
    paddingLeft: 10,
  },
});