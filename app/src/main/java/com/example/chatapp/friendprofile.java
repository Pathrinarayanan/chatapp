package com.example.chatapp;

import android.os.Bundle;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;

import com.bumptech.glide.Glide;
import com.example.chatapp.Model.Users;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

/** Shows another user's picture, name and mood. Expects their id in the "userprofileid" extra. */
public class friendprofile extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_friend_profile);

        String userId = getIntent().getStringExtra("userprofileid");
        if (userId == null) {
            showUnavailable();
            return;
        }

        FirebaseDatabase.getInstance().getReference("Users").child(userId)
                .addListenerForSingleValueEvent(new ValueEventListener() {
                    @Override
                    public void onDataChange(@NonNull DataSnapshot snapshot) {
                        if (isFinishing() || isDestroyed()) return;
                        Users user = snapshot.getValue(Users.class);
                        if (user == null) {
                            showUnavailable();
                        } else {
                            show(user);
                        }
                    }

                    @Override
                    public void onCancelled(@NonNull DatabaseError error) {
                        showUnavailable();
                    }
                });
    }

    private void show(Users user) {
        ((TextView) findViewById(R.id.friend_profile_name)).setText(user.getUsername());
        ((TextView) findViewById(R.id.friend_profile_mood)).setText(user.getMood());
        Glide.with(this).load(user.getImageURL()).placeholder(R.drawable.user).error(R.drawable.user)
                .into((ImageView) findViewById(R.id.friend_profile_image));
    }

    private void showUnavailable() {
        Toast.makeText(this, "Profile not available", Toast.LENGTH_SHORT).show();
        finish();
    }
}
