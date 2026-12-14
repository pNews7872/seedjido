package com.seedjido.golemlab.mixin;

import com.seedjido.golemlab.Recorder;

import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.ai.sensing.GolemSensor;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(GolemSensor.class)
public abstract class GolemSensorMixin {
	@Inject(method = "doTick", at = @At("HEAD"))
	private void golemlab$sensor(ServerLevel level, LivingEntity entity, CallbackInfo ci) {
		Recorder.golemSensor(level, entity);
	}

	@Inject(method = "golemDetected", at = @At("HEAD"))
	private static void golemlab$detected(LivingEntity entity, CallbackInfo ci) {
		Recorder.golemDetected(entity);
	}
}
