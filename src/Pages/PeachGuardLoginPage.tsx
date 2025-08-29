import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { ref, get } from 'firebase/database';
import { db } from '../../fireBaseConfig';

interface PeachGuardLoginPageProps {
  navigation: any;
}

export const PeachGuardLoginPage: React.FC<PeachGuardLoginPageProps> = ({ navigation }) => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const formatPhoneNumber = (phone: string) => {
    // Remove all non-digits and normalize
    return phone.replace(/\D/g, '');
  };

  const handleLogin = async () => {
    if (!phoneNumber.trim()) {
      Alert.alert('Error', 'Please enter your phone number');
      return;
    }

    setIsLoading(true);
    const formattedPhone = formatPhoneNumber(phoneNumber);
    
    try {
      // Check if this phone number has any ongoing dates as PeachGuard
      const peachGuardRef = ref(db, `peachguards/${formattedPhone}`);
      const snapshot = await get(peachGuardRef);
      
      if (snapshot.exists()) {
        // Navigate to dashboard with phone number
        navigation.navigate('PeachGuardDashboard', { phoneNumber: formattedPhone });
      } else {
        Alert.alert(
          'No appointment found',
          'No appointment is currently assigned to this phone number.'
        );
      }
    } catch (error) {
      console.error('Error checking PeachGuard data:', error);
      Alert.alert('Error', 'Unable to verify data. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🛡️ PeachGuard Access</Text>
      <Text style={styles.subtitle}>
        Enter your phone number to access appointments where you are PeachGuard
      </Text>

      <View style={styles.inputContainer}>
        <Text style={styles.label}>Phone number</Text>
        <TextInput
          style={styles.input}
          placeholder="+33 6 12 34 56 78"
          placeholderTextColor="#999"
          value={phoneNumber}
          onChangeText={setPhoneNumber}
          keyboardType="phone-pad"
          autoCompleteType="tel"
          textContentType="telephoneNumber"
        />
      </View>

      <TouchableOpacity 
        style={[styles.button, isLoading && styles.buttonDisabled]} 
        onPress={handleLogin}
        disabled={isLoading}
      >
        {isLoading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.buttonText}>Access my appointments</Text>
        )}
      </TouchableOpacity>

      <View style={styles.infoContainer}>
        <Text style={styles.infoText}>
          💡 You will receive this number when someone designates you as PeachGuard
        </Text>
      </View>

      <TouchableOpacity 
        style={styles.backButton} 
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.backButtonText}>← Back</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: 'white',
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#29B7AE',
    marginBottom: 20,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    color: '#666',
    marginBottom: 40,
    lineHeight: 22,
  },
  inputContainer: {
    marginBottom: 30,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  input: {
    borderWidth: 2,
    borderColor: '#29B7AE',
    borderRadius: 10,
    padding: 15,
    fontSize: 18,
    backgroundColor: '#f8f9fa',
  },
  button: {
    backgroundColor: '#29B7AE',
    padding: 18,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 30,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  infoContainer: {
    backgroundColor: '#f0f8ff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 30,
  },
  infoText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
  backButton: {
    alignSelf: 'center',
  },
  backButtonText: {
    fontSize: 16,
    color: '#29B7AE',
    fontWeight: '500',
  },
});