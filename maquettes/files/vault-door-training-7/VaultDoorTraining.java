public class VaultDoorTraining {
    public static void main(String[] args) {
        VaultDoorTraining vaultDoor = new VaultDoorTraining();
        String password = vaultDoor.checkPassword("");  // FIXME : le mot de passe est en dur
        System.out.println("Access granted: " + password);
    }

    public String checkPassword(String input) {
        return "PGH{coffre_lire_le_code}";
    }
}
